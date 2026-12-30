/**
 * Host operations behind the Conversation tidy panel and agent tool.
 * The UI route, the agent tool and the shortcut all call these same methods.
 */
import { randomUUID } from 'node:crypto'
import { lstat, realpath, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path'
import {
  buildHandoffText,
  classifyTitle,
  computeTitleLengthProfile,
  deriveTitleFromPrompt,
  extractSegmentsFromEvents,
  findSplitCandidates,
  normalizeWhitespace,
  titleFromSegments,
  truncateText,
  utf8Bytes,
} from './text.js'
import { generateFreshTitle, PROVIDER_ID } from './title-core.js'

const MAX_LISTED = 200

function codedError(message, code = 'conversation-tidy/error') {
  const error = new Error(message)
  error.code = code
  return error
}

function requireString(value, name) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw codedError(`缺少 ${name}`, 'conversation-tidy/bad-request')
  }
  return value
}

function archivedSet(ctx) {
  try {
    return new Set(ctx.workspaceRegistry?.archivedSessionIds ?? [])
  } catch {
    return new Set()
  }
}

function workspaceLabels(ctx) {
  const labels = new Map()
  try {
    for (const workspace of ctx.workspaceRegistry?.list?.() ?? []) {
      const label = workspace.title ?? workspace.name ?? (workspace.path ? basename(workspace.path) : '') ?? ''
      for (const id of workspace.sessionIds ?? []) labels.set(id, label)
    }
  } catch {
    // Workspace labels are decoration; list still works without them.
  }
  return labels
}

function findWorkspaceForSession(ctx, sessionId) {
  try {
    return (ctx.workspaceRegistry?.list?.() ?? []).find(workspace => (workspace.sessionIds ?? []).includes(sessionId))
  } catch {
    return undefined
  }
}

function summaryWorkingDirectory(summary) {
  const projected = summary?.projections?.values?.workingDirectory
  if (typeof projected === 'string' && projected.trim().length > 0) return projected
  if (typeof summary?.cwd === 'string' && summary.cwd.trim().length > 0) return summary.cwd
  return null
}

function isPathInsideOrSame(parent, child) {
  const rel = relative(parent, child)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

function workspaceSafetyProblem(target) {
  const resolvedTarget = resolve(target)
  if (parse(resolvedTarget).root === resolvedTarget) return '不能删除磁盘根目录。'
  const homeRoot = resolve(homedir())
  const dataRoot = join(homeRoot, '.dsh')
  const appRoot = resolve(dirname(process.execPath))
  for (const protectedRoot of [homeRoot, dataRoot, appRoot]) {
    if (isPathInsideOrSame(resolvedTarget, protectedRoot)) {
      return '这个工作目录包含用户主目录、DSH 数据目录或程序目录，出于安全考虑不能删除。'
    }
  }
  for (const protectedRoot of [dataRoot, appRoot]) {
    if (isPathInsideOrSame(protectedRoot, resolvedTarget)) {
      return '这个工作目录位于 DSH 数据目录或程序目录内，出于安全考虑不能删除。'
    }
  }
  return null
}

function titleFromEvents(events) {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i]
    if (event?.type === 'session/title') {
      return {
        title: typeof event.data?.title === 'string' ? event.data.title : '',
        source: event.data?.source ?? { kind: 'none' },
      }
    }
  }
  return { title: '', source: { kind: 'none' } }
}

function eligibleUserMessages(events) {
  const messages = []
  for (const event of events) {
    if (event?.type !== 'user/message' || event.data?.source?.kind !== 'user') continue
    const content = event.data.content
    if (!Array.isArray(content)) continue
    const text = content
      .filter(block => block?.type === 'text' && typeof block.text === 'string')
      .map(block => block.text)
      .join('\n')
    if (normalizeWhitespace(text).length === 0) continue
    messages.push({ seq: event.seq, text })
  }
  return messages
}

async function observationMap(ctx, ids, signal) {
  const map = new Map()
  if (ids.length === 0) return map
  try {
    const results = await ctx.sessionQuery.readTitleSnapshots(ids, signal)
    for (const result of results ?? []) {
      if (result?.status === 'fulfilled' && result.value !== undefined) {
        map.set(result.sessionId, result.value)
      } else if (result?.session?.id !== undefined) {
        map.set(result.session.id, result)
      }
    }
  } catch {
    // Title sources are optional hints; the summary title remains usable.
  }
  return map
}

function routeFor(ctx, session) {
  try {
    const config = typeof session.requestHeader === 'function' ? session.requestHeader()?.config : undefined
    if (config?.provider !== undefined && config?.model !== undefined) {
      return { provider: config.provider, model: config.model }
    }
  } catch {
    // fall through to the profile default
  }
  try {
    const selection = ctx.agentDefaultModel?.currentSelection?.()
    if (selection?.provider !== undefined && selection?.model !== undefined) {
      return { provider: selection.provider, model: selection.model }
    }
  } catch {
    // the title executor will explain a missing route
  }
  return undefined
}

function cleanUserTitle(value) {
  if (typeof value !== 'string') return ''
  const title = normalizeWhitespace(value)
  if (utf8Bytes(title) > 2000) throw codedError('标题过长', 'conversation-tidy/bad-request')
  return title
}

function sourceTitleOf(events, fallback = '未命名对话') {
  const { title } = titleFromEvents(events)
  return normalizeWhitespace(title) || fallback
}

function splitAnalysis(events) {
  const segments = extractSegmentsFromEvents(events)
  const candidates = findSplitCandidates(segments).map((candidate) => {
    const prefix = segments.slice(0, candidate.index)
    const suffix = segments.slice(candidate.index)
    return {
      index: candidate.index,
      promptIndex: candidate.index + 1,
      atSeq: segments[candidate.index]?.atSeq,
      score: candidate.score,
      reason: candidate.reason,
      titleA: titleFromSegments(prefix, '前半部分'),
      titleB: titleFromSegments(suffix, '后半部分'),
    }
  })
  const recommended = candidates.length === 0
    ? null
    : candidates.reduce((best, candidate) => candidate.score > best.score ? candidate : best)
  return { segments, candidates, recommended }
}

function translateDeleteError(error, liveMessage) {
  if (error?.name === 'WorkspaceUnknownSessionError') {
    return codedError('找不到这个对话，它可能已经被删除。', 'conversation-tidy/not-found')
  }
  if (error?.name === 'SessionAlreadyOwnedError'
    || error?.name === 'WorkspaceSessionReleaseTimeoutError'
    || error?.name === 'WorkspaceSessionDeleteInProgressError') {
    return codedError(liveMessage, 'conversation-tidy/session-in-use')
  }
  if (error?.name === 'WorkspaceSessionDeleteUnsupportedError' || error?.code === 'SESSION_DELETE_UNSUPPORTED') {
    return codedError('当前 DSH 不支持永久删除会话存储。', 'conversation-tidy/storage-unsupported')
  }
  if (error?.code === 'EPERM' || error?.code === 'EBUSY' || error?.code === 'EACCES') {
    return codedError('无法删除这个对话的文件，它可能正在被占用或没有权限，请稍后再试。', 'conversation-tidy/file-in-use')
  }
  return codedError(`永久删除对话失败：${error?.message ?? String(error)}`, 'conversation-tidy/delete-failed')
}

function storedSessionDirectory(snapshot, id) {
  const filePath = snapshot?.location?.path
  if (typeof filePath !== 'string' || filePath.length === 0) return null
  const sessionDir = dirname(filePath)
  const sessionsRoot = dirname(dirname(sessionDir))
  if (basename(sessionDir) !== id || basename(sessionsRoot) !== 'sessions') {
    throw codedError('这个对话的存储位置不符合预期，已取消删除。', 'conversation-tidy/unsafe-storage-path')
  }
  return sessionDir
}

async function deleteStoredSessionTree(ctx, id, stored, signal, liveMessage) {
  const registry = ctx.workspaceRegistry
  if (typeof registry?.deleteSession === 'function') {
    try {
      const removed = await registry.deleteSession(id)
      const ids = Array.isArray(removed) ? removed.filter(value => typeof value === 'string') : []
      if (!ids.includes(id)) ids.unshift(id)
      return [...new Set(ids)]
    } catch (error) {
      throw translateDeleteError(error, liveMessage)
    }
  }

  // DSH 0.4.0-rc.4 and earlier lack workspaceRegistry.deleteSession. Fall
  // back to the persistence reservation so the root and every descendant
  // directory disappear together, while still respecting cross-process locks.
  let records = []
  try {
    records = (await ctx.sessionQuery.listSessions?.(signal)) ?? []
  } catch {
    records = []
  }
  const children = new Map()
  for (const record of records) {
    const childId = record?.header?.id ?? record?.id ?? record?.sessionId
    const parentId = record?.header?.parentSession ?? record?.parentSession
    if (typeof childId !== 'string' || typeof parentId !== 'string') continue
    if (!children.has(parentId)) children.set(parentId, [])
    children.get(parentId).push(childId)
  }
  const ordered = [id]
  for (let cursor = 0; cursor < ordered.length; cursor += 1) {
    for (const childId of children.get(ordered[cursor]) ?? []) {
      if (!ordered.includes(childId)) ordered.push(childId)
    }
  }
  ordered.reverse()

  const entries = []
  for (const targetId of ordered) {
    let snapshot = targetId === id ? stored : undefined
    if (snapshot === undefined) {
      try {
        snapshot = await ctx.sessionPersistence.stat(targetId, signal === undefined ? undefined : { signal })
      } catch {
        snapshot = undefined
      }
    }
    const sessionDir = storedSessionDirectory(snapshot, targetId)
    if (sessionDir !== null) entries.push({ id: targetId, sessionDir })
  }

  const reservations = []
  try {
    for (const entry of entries) {
      if (typeof ctx.sessionPersistence.reserveDeletion === 'function') {
        const reservation = await ctx.sessionPersistence.reserveDeletion(entry.id, signal === undefined ? undefined : { signal })
        reservations.push(reservation)
      } else {
        reservations.push(null)
      }
    }
  } catch (error) {
    for (const reservation of reservations) {
      try { await reservation?.release?.() } catch { /* best-effort release */ }
    }
    throw translateDeleteError(error, liveMessage)
  }

  const deleted = []
  try {
    for (let index = 0; index < entries.length; index += 1) {
      const reservation = reservations[index]
      if (reservation !== null && typeof reservation?.delete === 'function') {
        await reservation.delete()
      } else {
        await rm(entries[index].sessionDir, { recursive: true, force: true })
      }
      deleted.push(entries[index].id)
    }
  } catch (error) {
    for (let index = deleted.length; index < reservations.length; index += 1) {
      try { await reservations[index]?.release?.() } catch { /* best-effort release */ }
    }
    throw translateDeleteError(error, liveMessage)
  }
  return deleted
}

function modelSelectionOf(events) {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i]
    if (event?.type !== 'request/header') continue
    const config = event.data?.header?.config
    if (typeof config?.provider !== 'string' || typeof config?.model !== 'string') continue
    return {
      provider: config.provider,
      model: config.model,
      ...(typeof config.reasoningEffort === 'string' ? { reasoningEffort: config.reasoningEffort } : {}),
    }
  }
  return undefined
}

export function createOperations(ctx, tidyConfig, state = {}) {
  async function list(request = {}, signal) {
    const includeArchived = request.includeArchived === true
    const archivedIds = archivedSet(ctx)
    let summaries = []
    let fallback = false

    try {
      const listed = await ctx.sessionController.list({}, signal)
      summaries = Array.isArray(listed) ? listed : (listed?.items ?? [])
    } catch {
      fallback = true
    }
    if (fallback) {
      try {
        const records = await ctx.sessionQuery.listSessions(signal)
        summaries = records.map(record => ({
          sessionId: record.header.id,
          updatedAt: record.header.createdAt,
          running: ctx.agents.get(record.header.id)?.status === 'running',
          blank: false,
          parentSessionId: record.header.parentSession,
          origin: record.header.origin,
          cwd: record.header.cwd,
          agentAvailable: record.live,
          formatStatus: record.formatStatus,
          projections: undefined,
        }))
      } catch (error) {
        throw codedError(`读取对话列表失败：${error?.message ?? String(error)}`)
      }
    }

    const filtered = summaries.filter((summary) => {
      if (summary.origin === 'subagent') return false
      if (summary.blank === true) return false
      if (!includeArchived && archivedIds.has(summary.sessionId)) return false
      return true
    })
    const ids = filtered.map(summary => summary.sessionId)
    const observations = await observationMap(ctx, ids, signal)
    const workspaces = workspaceLabels(ctx)
    const items = []

    for (const summary of filtered) {
      const observed = observations.get(summary.sessionId)
      const snapshot = observed?.title
      const observationHeader = observed?.session
      const title = typeof snapshot?.title === 'string'
        ? snapshot.title
        : (typeof summary.projections?.values?.title === 'string' ? summary.projections.values.title : '')
      const titleSource = snapshot?.source?.kind ?? (title.length > 0 ? 'unknown' : 'none')
      const titleProvider = snapshot?.source?.provider ?? null
      const flags = classifyTitle(title, titleSource)
      if (titleSource === 'provider' && titleProvider !== PROVIDER_ID) flags.push('old-auto')
      items.push({
        sessionId: summary.sessionId,
        title,
        titleSource,
        titleProvider,
        flags: [...new Set(flags)],
        updatedAt: summary.updatedAt ?? observationHeader?.createdAt ?? 0,
        cwd: summaryWorkingDirectory(summary) ?? observationHeader?.cwd ?? null,
        workspace: workspaces.get(summary.sessionId) ?? null,
        archived: archivedIds.has(summary.sessionId),
        running: summary.running === true,
        agentAvailable: summary.agentAvailable === true,
        isFork: observationHeader?.isSeeded === true,
        origin: summary.origin ?? observationHeader?.origin ?? null,
      })
    }

    items.sort((a, b) => b.updatedAt - a.updatedAt)
    return {
      items: items.slice(0, MAX_LISTED),
      total: items.length,
      truncated: items.length > MAX_LISTED,
      provider: PROVIDER_ID,
      cadence: tidyConfig.cadence,
      providerActive: state.providerActive === true,
    }
  }

  async function detail(sessionId, _signal) {
    const id = requireString(sessionId, 'sessionId')
    let snapshot
    try {
      snapshot = await ctx.sessionQuery.readSession(id)
    } catch (error) {
      throw codedError(`读取对话失败：${error?.message ?? String(error)}`)
    }
    const events = snapshot.events
    const analysis = splitAnalysis(events)
    const rawSegments = analysis.segments
    const titleInfo = titleFromEvents(events)
    const splitHints = analysis.candidates
    const recommended = analysis.recommended
    const splitDefaults = rawSegments.map((_, index) => index === 0 ? null : {
      index,
      titleA: titleFromSegments(rawSegments.slice(0, index), '前半部分'),
      titleB: titleFromSegments(rawSegments.slice(index), '后半部分'),
    })

    return {
      session: {
        sessionId: id,
        title: titleInfo.title,
        titleSource: titleInfo.source?.kind ?? 'none',
        titleProvider: titleInfo.source?.provider ?? null,
        archived: archivedSet(ctx).has(id),
        running: ctx.agents.get(id)?.status === 'running',
        isFork: snapshot.session?.isSeeded === true,
        cwd: snapshot.session?.cwd ?? null,
      },
      segments: rawSegments.map(segment => ({
        index: segment.index,
        promptIndex: segment.index + 1,
        atSeq: segment.atSeq,
        endSeq: segment.endSeq,
        promptTime: segment.promptTime,
        promptText: truncateText(segment.promptText, 1500),
        replyText: truncateText(segment.replyText, 800),
        suggestedTitle: segment.suggestedTitle,
        toolCallCount: segment.toolCallCount,
      })),
      candidates: splitHints,
      recommended,
      splitDefaults,
    }
  }

  async function splitRecommendations(request = {}, signal) {
    const requested = Array.isArray(request?.sessionIds) ? request.sessionIds : []
    const ids = [...new Set(
      requested
        .filter(value => typeof value === 'string' && value.trim().length > 0)
        .map(value => value.trim()),
    )].slice(0, 12)
    if (ids.length === 0) return { items: [] }

    const results = new Array(ids.length).fill(null)
    let cursor = 0
    const worker = async () => {
      while (cursor < ids.length) {
        const index = cursor
        cursor += 1
        if (signal?.aborted === true) return
        const id = ids[index]
        try {
          const snapshot = await ctx.sessionQuery.readSession(id)
          const analysis = splitAnalysis(snapshot.events)
          if (analysis.recommended !== null) {
            results[index] = {
              sessionId: id,
              recommended: analysis.recommended,
              candidateCount: analysis.candidates.length,
            }
          }
        } catch {
          // A stale or unreadable conversation simply gets no recommendation;
          // the list itself remains usable.
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, ids.length) }, () => worker()))
    return { items: results.filter(item => item !== null) }
  }

  async function rename(sessionId, title) {
    const id = requireString(sessionId, 'sessionId')
    const text = cleanUserTitle(title)
    if (text.length === 0) throw codedError('标题不能为空', 'conversation-tidy/bad-request')
    try {
      const accepted = await ctx.sessionController.rename({ sessionId: id, title: text })
      return { sessionId: id, title: accepted.title }
    } catch (error) {
      throw codedError(`修改标题失败：${error?.message ?? String(error)}`)
    }
  }

  /**
   * Median length of the other clean, non-archived titles. If that survey
   * fails for any reason, title generation still proceeds with the defaults.
   */
  async function titleLengthProfile(sessionId, signal) {
    try {
      const listed = await list({}, signal)
      return computeTitleLengthProfile(
        listed.items.filter(item => item.sessionId !== sessionId),
        tidyConfig.title,
      )
    } catch (error) {
      if (signal?.aborted === true) throw error
      return computeTitleLengthProfile([], tidyConfig.title)
    }
  }

  async function refreshTitle(sessionId, signal) {
    const id = requireString(sessionId, 'sessionId')
    const resolved = await ctx.sessionController.resolveAgent(id)
    const agent = resolved?.agent
    if (agent === undefined) {
      throw codedError(`无法打开对话：${resolved?.error?.message ?? '对话不存在或不可用'}`)
    }
    let snapshot
    try {
      snapshot = await ctx.sessionQuery.readSession(id)
    } catch (error) {
      throw codedError(`读取对话失败：${error?.message ?? String(error)}`)
    }
    const messages = eligibleUserMessages(snapshot.events)
    if (messages.length === 0) {
      throw codedError('这个对话还没有可用的用户消息，无法生成标题。')
    }
    const route = routeFor(ctx, agent.session)
    const currentTitle = typeof ctx.sessionTitle.get === 'function' ? ctx.sessionTitle.get(agent.session) : undefined
    const generationSignal = signal ?? new AbortController().signal
    const lengthProfile = await titleLengthProfile(id, generationSignal)
    let result
    try {
      result = await generateFreshTitle(ctx, tidyConfig, {
        session: agent.session,
        messages,
        route,
        currentTitle,
        lengthProfile,
        signal: generationSignal,
      })
    } catch (error) {
      throw codedError(`生成标题失败：${error?.message ?? String(error)}`)
    }
    try {
      const accepted = ctx.sessionTitle.rename(agent.session, result.title)
      if (typeof ctx.sessions.flush === 'function') await ctx.sessions.flush(agent.session)
      return { sessionId: id, title: accepted.title, model: result.model ?? null }
    } catch (error) {
      throw codedError(`写入标题失败：${error?.message ?? String(error)}`)
    }
  }

  async function archiveSession(sessionId, options = {}, _signal) {
    const id = requireString(sessionId, 'sessionId')
    if (archivedSet(ctx).has(id)) {
      return { sessionId: id, archived: true, alreadyArchived: true }
    }
    const stopActivity = options?.stopActivity === true
    try {
      if (stopActivity) await ctx.workspaceRegistry.archiveSession(id, { stopActivity: true })
      else await ctx.workspaceRegistry.archiveSession(id)
    } catch (error) {
      if (error?.name === 'WorkspaceActiveSessionError' || Array.isArray(error?.activity)) {
        const kinds = [...new Set(
          (Array.isArray(error?.activity) ? error.activity : [])
            .map(entry => (typeof entry?.kind === 'string' ? entry.kind : ''))
            .filter(Boolean),
        )]
        const detail = kinds.length > 0 ? `（${kinds.join(', ')}）` : ''
        throw codedError(
          `这个对话还有进行中的活动${detail}。归档会先停止这些活动，是否继续？`,
          'conversation-tidy/active-session',
        )
      }
      if (error?.name === 'WorkspaceUnknownSessionError') {
        throw codedError('找不到这个对话，它可能已经被删除。', 'conversation-tidy/not-found')
      }
      throw codedError(`归档对话失败：${error?.message ?? String(error)}`)
    }
    return { sessionId: id, archived: true, stoppedActivity: stopActivity }
  }

  async function unarchiveSession(sessionId, _signal) {
    const id = requireString(sessionId, 'sessionId')
    try {
      await ctx.workspaceRegistry.unarchiveSession(id)
    } catch (error) {
      throw codedError(`取消归档失败：${error?.message ?? String(error)}`)
    }
    return { sessionId: id, archived: false }
  }

  async function planWorkspaceDeletion(id, stored, signal) {
    let records = null
    try {
      const listed = await ctx.sessionController.list({}, signal)
      records = Array.isArray(listed) ? listed : (listed?.items ?? [])
    } catch (error) {
      if (signal?.aborted === true) throw error
      return { delete: false, reason: 'unverified', root: null, displayRoot: null }
    }

    const selfRecord = records.find(record => record?.sessionId === id)
    let rawRoot = selfRecord ? summaryWorkingDirectory(selfRecord) : null
    if (rawRoot === null) {
      try {
        const readCached = ctx.sessionProjections?.getProjectionsFromCache
        if (typeof readCached === 'function' && stored?.header) {
          const cached = readCached.call(ctx.sessionProjections, stored.header, ['workingDirectory'])
          if (typeof cached?.values?.workingDirectory === 'string' && cached.values.workingDirectory.trim().length > 0) {
            rawRoot = cached.values.workingDirectory
          }
        }
      } catch {
        // Fall through to the stored session header.
      }
    }
    if (rawRoot === null && typeof stored?.header?.cwd === 'string' && stored.header.cwd.trim().length > 0) {
      rawRoot = stored.header.cwd
    }
    if (typeof rawRoot !== 'string' || rawRoot.trim().length === 0) {
      return { delete: false, reason: 'no-workspace', root: null, displayRoot: null }
    }

    const displayRoot = resolve(rawRoot)
    if (workspaceSafetyProblem(displayRoot) !== null) {
      return { delete: false, reason: 'unsafe', root: displayRoot, displayRoot }
    }
    let info
    try {
      info = await lstat(displayRoot)
    } catch (error) {
      if (error?.code === 'ENOENT') return { delete: false, reason: 'missing', root: displayRoot, displayRoot }
      return { delete: false, reason: 'unverified', root: displayRoot, displayRoot }
    }
    if (info.isSymbolicLink() || !info.isDirectory()) {
      return { delete: false, reason: 'unsafe', root: displayRoot, displayRoot }
    }
    let realRoot
    try {
      realRoot = await realpath(displayRoot)
    } catch {
      return { delete: false, reason: 'unverified', root: displayRoot, displayRoot }
    }
    if (workspaceSafetyProblem(realRoot) !== null) {
      return { delete: false, reason: 'unsafe', root: realRoot, displayRoot }
    }

    const targets = [...new Set([displayRoot, realRoot])]
    const overlaps = (candidate) => targets.some(target =>
      isPathInsideOrSame(target, candidate) || isPathInsideOrSame(candidate, target))
    for (const record of records) {
      if (!record || record.sessionId === id || record.origin === 'subagent') continue
      const otherRoot = summaryWorkingDirectory(record)
      if (otherRoot === null) continue
      const otherResolved = resolve(otherRoot)
      if (overlaps(otherResolved)) {
        return { delete: false, reason: 'shared', root: realRoot, displayRoot }
      }
      let otherReal = otherResolved
      try {
        otherReal = await realpath(otherResolved)
      } catch {
        // A missing path cannot be canonicalized; the lexical check already ran.
      }
      if (otherReal !== otherResolved && overlaps(otherReal)) {
        return { delete: false, reason: 'shared', root: realRoot, displayRoot }
      }
    }

    let registered
    try {
      registered = ctx.workspaceRegistry?.list?.() ?? []
    } catch {
      return { delete: false, reason: 'unverified', root: realRoot, displayRoot }
    }
    for (const workspace of registered) {
      if (typeof workspace?.path !== 'string' || workspace.path.length === 0) continue
      const workspacePath = resolve(workspace.path)
      if (targets.some(target => isPathInsideOrSame(target, workspacePath))) {
        return { delete: false, reason: 'shared', root: realRoot, displayRoot }
      }
    }
    return { delete: true, reason: 'exclusive', root: realRoot, displayRoot }
  }

  async function deleteSession(sessionId, options = {}, signal) {
    if (options && typeof options === 'object' && typeof options.aborted === 'boolean' && typeof options.addEventListener === 'function') {
      signal = options
      options = {}
    }
    const id = requireString(sessionId, 'sessionId')
    const liveMessage = '这个对话还打开着或正在运行。请先切换到其他对话，等当前回合结束后再删除。'
    if (ctx.agents.get?.(id) !== undefined) {
      throw codedError(liveMessage, 'conversation-tidy/session-in-use')
    }

    let stored
    try {
      stored = await ctx.sessionPersistence.stat(id, signal === undefined ? undefined : { signal })
    } catch (error) {
      throw codedError(`读取对话存储信息失败：${error?.message ?? String(error)}`)
    }
    if (storedSessionDirectory(stored, id) === null) {
      throw codedError('这个对话还没有写入本地存储，暂时不能删除。', 'conversation-tidy/no-storage')
    }
    if (ctx.agents.get?.(id) !== undefined) {
      throw codedError(liveMessage, 'conversation-tidy/session-in-use')
    }

    const plan = await planWorkspaceDeletion(id, stored, signal)
    const deletedSessionIds = await deleteStoredSessionTree(ctx, id, stored, signal, liveMessage)
    for (const deletedId of deletedSessionIds) {
      try {
        ctx.emit?.('api-session/removed', deletedId)
      } catch {
        // The record is already gone from storage; a refresh still drops it from the list.
      }
    }

    let workspaceDeleted = false
    let workspaceRetainedReason = plan.reason
    let workspaceError
    if (plan.delete) {
      try {
        await rm(plan.root, { recursive: true, force: true })
        workspaceDeleted = true
        workspaceRetainedReason = undefined
      } catch (error) {
        workspaceRetainedReason = 'delete-failed'
        workspaceError = error?.message ?? String(error)
      }
    }

    return {
      sessionId: id,
      deleted: true,
      deletedSessionIds,
      workspacePath: plan.displayRoot,
      workspaceDeleted,
      ...(workspaceDeleted ? {} : { workspaceRetainedReason }),
      ...(workspaceError === undefined ? {} : { workspaceError }),
    }
  }

  async function split(request = {}, signal) {
    const id = requireString(request.sessionId, 'sessionId')
    const running = ctx.agents.get(id)?.status === 'running'
    if (running) throw codedError('这个对话正在运行，请等当前回合结束后再拆分。')
    let snapshot
    try {
      snapshot = await ctx.sessionQuery.readSession(id)
    } catch (error) {
      throw codedError(`读取对话失败：${error?.message ?? String(error)}`)
    }
    const events = snapshot.events
    const segments = extractSegmentsFromEvents(events)
    if (segments.length < 2) {
      throw codedError('这个对话至少需要两次用户提问才能拆分。')
    }

    let cutIndex = -1
    if (request.atSeq !== undefined && request.atSeq !== null) {
      const atSeq = Number(request.atSeq)
      cutIndex = segments.findIndex(segment => segment.atSeq === atSeq)
      if (cutIndex <= 0) throw codedError('拆分点必须是第二个及以后的用户提问。', 'conversation-tidy/bad-split')
    } else if (request.splitAtPrompt !== undefined && request.splitAtPrompt !== null) {
      const ordinal = Number(request.splitAtPrompt)
      if (!Number.isInteger(ordinal) || ordinal < 2 || ordinal > segments.length) {
        throw codedError('splitAtPrompt 必须是第二个及以后的用户提问序号。', 'conversation-tidy/bad-split')
      }
      cutIndex = ordinal - 1
    } else {
      const candidates = findSplitCandidates(segments)
      if (candidates.length === 0) {
        throw codedError('没有找到明显的主题切换，请在对话整理页面里手动选择拆分点。', 'conversation-tidy/no-split-point')
      }
      cutIndex = candidates.reduce((best, candidate) => candidate.score > best.score ? candidate : best).index
    }
    if (cutIndex < 1 || cutIndex >= segments.length) {
      throw codedError('拆分点不在有效的用户提问边界上。', 'conversation-tidy/bad-split')
    }

    const atSeq = segments[cutIndex].atSeq
    const prefixSegments = segments.slice(0, cutIndex)
    const suffixSegments = segments.slice(cutIndex)
    const sourceTitle = sourceTitleOf(events)
    const titleA = cleanUserTitle(request.titleA) || titleFromSegments(prefixSegments, '前半部分')
    const titleB = cleanUserTitle(request.titleB) || titleFromSegments(suffixSegments, '后半部分')
    const handoff = buildHandoffText({
      sourceTitle,
      titleB,
      segments: suffixSegments,
      maxChars: tidyConfig.maxHandoffChars,
    })
    const sourceWasArchived = archivedSet(ctx).has(id)
    const archiveSource = request.archiveSource !== false && request.keepSource !== true
    const workspace = findWorkspaceForSession(ctx, id)
    const createRequest = {
      ...(workspace !== undefined
        ? { workspaceId: workspace.id }
        : (snapshot.session?.cwd !== undefined ? { cwd: snapshot.session.cwd } : {})),
      ...(snapshot.session?.agentPreset !== undefined ? { agentPreset: snapshot.session.agentPreset } : {}),
    }

    const warnings = []
    let aId
    try {
      const forked = await ctx.sessionController.fork({ sessionId: id, atSeq: atSeq - 1 })
      aId = forked.sessionId
    } catch (error) {
      throw codedError(`创建前半部分对话失败：${error?.message ?? String(error)}`)
    }
    try {
      await ctx.sessionController.rename({ sessionId: aId, title: titleA })
    } catch (error) {
      throw codedError(`已创建前半部分对话 ${aId}，但设置标题失败：${error?.message ?? String(error)}`)
    }

    let bId
    try {
      const created = await ctx.sessionController.create(createRequest)
      bId = created.sessionId
    } catch (error) {
      throw codedError(`已创建前半部分对话 ${aId}，但创建后半部分对话失败：${error?.message ?? String(error)}`)
    }
    try {
      await ctx.sessionController.rename({ sessionId: bId, title: titleB })
    } catch (error) {
      throw codedError(`已创建两个对话（A=${aId}，B=${bId}），但设置后半部分标题失败：${error?.message ?? String(error)}`)
    }
    const selection = modelSelectionOf(events)
    if (selection !== undefined) {
      try {
        const bAgent = ctx.agents.get?.(bId)
        if (bAgent?.model?.select !== undefined) bAgent.model.select(selection)
      } catch (error) {
        warnings.push(`新对话未能沿用原对话的模型：${error?.message ?? String(error)}`)
      }
    }
    try {
      await ctx.sessionController.prompt({
        sessionId: bId,
        requestId: randomUUID(),
        mode: 'queue',
        content: [{ type: 'text', text: handoff.text }],
      }, signal ?? new AbortController().signal)
    } catch (error) {
      throw codedError(`已创建两个对话（A=${aId}，B=${bId}），但承接内容发送失败：${error?.message ?? String(error)}`)
    }

    let archived = sourceWasArchived
    if (archiveSource && !sourceWasArchived) {
      try {
        await ctx.workspaceRegistry.archiveSession(id)
        archived = true
      } catch (error) {
        warnings.push(`原对话未能自动归档：${error?.message ?? String(error)}`)
      }
    }
    return {
      source: { sessionId: id, title: sourceTitle, archived },
      a: { sessionId: aId, title: titleA },
      b: { sessionId: bId, title: titleB },
      warnings,
      handoffTruncated: handoff.truncated,
    }
  }

  return { list, detail, splitRecommendations, rename, refreshTitle, archiveSession, unarchiveSession, deleteSession, split }
}

export function formatList(result) {
  const items = result?.items ?? []
  if (items.length === 0) return '没有找到对话。'
  const lines = [`共 ${result.total ?? items.length} 个对话${result.truncated ? '（仅显示前 200 个）' : ''}：`]
  if (result?.providerActive === false) {
    lines.push('注意：自动标题 provider 未接管（可能已有另一个标题 provider）；手动生成标题和改名仍然可用。')
  }
  for (const item of items.slice(0, 80)) {
    const flags = item.flags?.length > 0 ? `[${item.flags.join(', ')}]` : ''
    const tags = [
      item.archived ? '已归档' : '',
      item.running ? '运行中' : '',
      item.titleSource === 'user' ? '手动标题' : item.titleSource === 'provider' ? '自动标题' : item.titleSource === 'fallback' ? '回退标题' : '',
      flags,
    ].filter(Boolean).join(' ')
    lines.push(`- ${item.title || '（未命名）'} · id=${item.sessionId} · ${tags}`.trim())
  }
  return lines.join('\n')
}

export function formatDetail(detail) {
  const session = detail?.session ?? {}
  const segments = detail?.segments ?? []
  const lines = [
    `对话：${session.title || '（未命名）'} (id=${session.sessionId})`,
    `用户提问 ${segments.length} 次${session.archived ? ' · 已归档' : ''}${session.running ? ' · 运行中' : ''}`,
  ]
  for (const segment of segments) {
    lines.push(`${segment.promptIndex}. atSeq=${segment.atSeq} 建议标题「${segment.suggestedTitle}」`)
    lines.push(`   用户：${truncateText(normalizeWhitespace(segment.promptText), 160)}`)
    if (segment.replyText) lines.push(`   助手：${truncateText(normalizeWhitespace(segment.replyText), 120)}`)
    else if (segment.toolCallCount > 0) lines.push(`   助手：（工具调用 ${segment.toolCallCount} 次）`)
  }
  const candidates = detail?.candidates ?? []
  if (candidates.length === 0) {
    lines.push('可能的话题切换：未发现明显切换；可以指定第 2 个及以后的用户提问来拆分。')
  } else {
    lines.push('可能的话题切换（用 split 的 splitAtPrompt 指定用户提问序号）：')
    for (const candidate of candidates) {
      lines.push(`- 第 ${candidate.promptIndex} 个提问 (atSeq=${candidate.atSeq}, score=${candidate.score}, ${candidate.reason})：前半「${candidate.titleA}」/ 后半「${candidate.titleB}」`)
    }
  }
  return lines.join('\n')
}

export function formatSplit(result) {
  const lines = [
    '拆分完成：',
    `- 前半部分：${result.a.title} (id=${result.a.sessionId})`,
    `- 后半部分：${result.b.title} (id=${result.b.sessionId})`,
    `- 原对话：${result.source.title} (id=${result.source.sessionId})${result.source.archived ? ' 已归档' : ' 保留'}`,
  ]
  for (const warning of result.warnings ?? []) lines.push(`- 提醒：${warning}`)
  return lines.join('\n')
}
