/**
 * Host operations behind the Conversation tidy panel and agent tool.
 * The UI route, the agent tool and the shortcut all call these same methods.
 */
import { randomUUID } from 'node:crypto'
import { lstat, mkdir, rename as renamePath } from 'node:fs/promises'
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

function workspaceSafetyProblem(target, trashRoot) {
  const resolvedTarget = resolve(target)
  if (parse(resolvedTarget).root === resolvedTarget) return '不能连带删除磁盘根目录。'
  const trash = resolve(trashRoot)
  const dataRoot = dirname(trash)
  const appRoot = resolve(dirname(process.execPath))
  const homeRoot = resolve(homedir())
  for (const protectedRoot of [dataRoot, appRoot, homeRoot]) {
    if (isPathInsideOrSame(resolvedTarget, protectedRoot)) {
      return '这个工作目录包含 DSH 或用户目录，出于安全考虑不能连带删除。'
    }
  }
  if (isPathInsideOrSame(dataRoot, resolvedTarget) || isPathInsideOrSame(appRoot, resolvedTarget)) {
    return '这个工作目录位于 DSH 的数据目录或程序目录内，出于安全考虑不能连带删除。'
  }
  if (isPathInsideOrSame(trash, resolvedTarget) || isPathInsideOrSame(resolvedTarget, trash)) {
    return '这个工作目录与对话回收站位置重叠，已取消连带删除。'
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
    const rawSegments = extractSegmentsFromEvents(events)
    const rawCandidates = findSplitCandidates(rawSegments)
    const titleInfo = titleFromEvents(events)
    const splitHints = rawCandidates.map((candidate) => {
      const prefix = rawSegments.slice(0, candidate.index)
      const suffix = rawSegments.slice(candidate.index)
      return {
        index: candidate.index,
        promptIndex: candidate.index + 1,
        atSeq: rawSegments[candidate.index]?.atSeq,
        score: candidate.score,
        reason: candidate.reason,
        titleA: titleFromSegments(prefix, '前半部分'),
        titleB: titleFromSegments(suffix, '后半部分'),
      }
    })
    const recommended = splitHints.length === 0
      ? null
      : splitHints.reduce((best, candidate) => candidate.score > best.score ? candidate : best)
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
    const filePath = stored?.location?.path
    if (typeof filePath !== 'string' || filePath.length === 0) {
      throw codedError('这个对话还没有写入本地存储，暂时不能删除。', 'conversation-tidy/no-storage')
    }

    const sessionDir = dirname(filePath)
    const sessionsRoot = dirname(dirname(sessionDir))
    if (basename(sessionDir) !== id || basename(sessionsRoot) !== 'sessions') {
      throw codedError('这个对话的存储位置不符合预期，已取消删除。', 'conversation-tidy/unsafe-storage-path')
    }
    if (ctx.agents.get?.(id) !== undefined) {
      throw codedError(liveMessage, 'conversation-tidy/session-in-use')
    }

    const trashRoot = join(dirname(sessionsRoot), 'conversation-tidy-trash')
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const destination = join(trashRoot, `${stamp}-${id}`)

    const deleteWorkspaceFiles = options?.deleteWorkspaceFiles === true
    let workspaceRoot = null
    let workspaceTrashPath = null

    if (deleteWorkspaceFiles) {
      let records = null
      try {
        const listed = await ctx.sessionController.list({}, signal)
        records = Array.isArray(listed) ? listed : (listed?.items ?? [])
      } catch (error) {
        if (signal?.aborted === true) throw error
      }
      if (records === null) {
        throw codedError('无法读取对话列表来确认工作目录是否被其他对话共用，已取消连带删除。', 'conversation-tidy/workspace-check-failed')
      }

      const selfSummary = records.find(record => record?.sessionId === id)
      let rawRoot = summaryWorkingDirectory(selfSummary)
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
        throw codedError('这个对话没有记录工作目录，无法连带删除文件。', 'conversation-tidy/workspace-missing')
      }

      workspaceRoot = resolve(rawRoot)
      const safety = workspaceSafetyProblem(workspaceRoot, trashRoot)
      if (safety !== null) throw codedError(safety, 'conversation-tidy/unsafe-workspace')

      let info
      try {
        info = await lstat(workspaceRoot)
      } catch (error) {
        if (error?.code === 'ENOENT') {
          throw codedError('找不到这个对话的工作目录，已取消连带删除。', 'conversation-tidy/workspace-missing')
        }
        throw codedError(`无法读取工作目录信息：${error?.message ?? String(error)}`)
      }
      if (info.isSymbolicLink() || !info.isDirectory()) {
        throw codedError('这个对话的工作目录不是真实文件夹（可能是符号链接或普通文件），出于安全考虑不能连带删除。', 'conversation-tidy/unsafe-workspace')
      }

      const otherSessions = records.filter((record) => {
        if (!record || record.sessionId === id || record.origin === 'subagent') return false
        const otherRoot = summaryWorkingDirectory(record)
        return otherRoot !== null && isPathInsideOrSame(workspaceRoot, resolve(otherRoot))
      })
      const liveOthers = otherSessions.filter(record => record.running === true || ctx.agents.get?.(record.sessionId) !== undefined)
      if (liveOthers.length > 0) {
        throw codedError(`这个工作目录还关联着 ${liveOthers.length} 个正在打开或运行的对话，无法连带删除。请先结束或切换到其他对话后再试。`, 'conversation-tidy/workspace-in-use')
      }

      let affectedWorkspaces = []
      try {
        affectedWorkspaces = (ctx.workspaceRegistry?.list?.() ?? []).filter(workspace =>
          typeof workspace?.path === 'string' &&
          workspace.path.length > 0 &&
          isPathInsideOrSame(workspaceRoot, resolve(workspace.path)),
        )
      } catch {
        // A missing workspace registry only removes the extra warning.
      }
      if (otherSessions.length > 0 || affectedWorkspaces.length > 0) {
        const parts = []
        if (otherSessions.length > 0) parts.push(`还有 ${otherSessions.length} 个其他对话使用这个工作目录`)
        if (affectedWorkspaces.length > 0) {
          const labels = affectedWorkspaces.slice(0, 3).map(workspace => `「${workspace.title ?? workspace.name ?? basename(workspace.path)}」`)
          parts.push(affectedWorkspaces.length > 3
            ? `这里包含 ${affectedWorkspaces.length} 个工作区`
            : `这里是工作区 ${labels.join('、')} 的根目录或其上级目录`)
        }
        if (options?.confirmSharedWorkspace !== true) {
          throw codedError(
            `${parts.join('；')}。连带删除会把其中的全部文件与文件夹一并移入回收站，是否继续？`,
            'conversation-tidy/workspace-shared',
          )
        }
      }
      workspaceTrashPath = `${destination}-workspace`
    }

    try {
      await mkdir(trashRoot, { recursive: true })
    } catch (error) {
      throw codedError(`创建回收站目录失败：${error?.message ?? String(error)}`)
    }

    if (workspaceTrashPath !== null) {
      try {
        await renamePath(workspaceRoot, workspaceTrashPath)
      } catch (error) {
        if (error?.code === 'ENOENT') {
          throw codedError('找不到这个对话的工作目录，已取消连带删除。', 'conversation-tidy/workspace-missing')
        }
        if (error?.code === 'EXDEV') {
          throw codedError('工作目录与回收站不在同一个磁盘上，无法安全移入回收站，已取消连带删除（会话本身未移动）。', 'conversation-tidy/workspace-cross-device')
        }
        if (error?.code === 'EPERM' || error?.code === 'EBUSY' || error?.code === 'EACCES') {
          throw codedError('无法移动这个对话的工作目录，它可能正在被占用或其中文件没有权限，已取消连带删除（会话本身未移动）。', 'conversation-tidy/workspace-file-in-use')
        }
        throw codedError(`移动工作目录失败：${error?.message ?? String(error)}（会话本身未移动）`)
      }
    }

    try {
      await renamePath(sessionDir, destination)
    } catch (error) {
      if (workspaceTrashPath !== null) {
        try {
          await renamePath(workspaceTrashPath, workspaceRoot)
        } catch (rollbackError) {
          throw codedError(`删除对话失败：${error?.message ?? String(error)}；工作目录未能移回原处：${rollbackError?.message ?? String(rollbackError)}。工作目录仍在回收站：${workspaceTrashPath}`, 'conversation-tidy/rollback-failed')
        }
      }
      if (error?.code === 'ENOENT') {
        throw codedError('找不到这个对话的会话文件，它可能已经被删除。', 'conversation-tidy/not-found')
      }
      if (error?.code === 'EPERM' || error?.code === 'EBUSY') {
        throw codedError('无法移动这个对话的文件，它可能正在被占用，请稍后再试。', 'conversation-tidy/file-in-use')
      }
      throw codedError(`删除对话失败：${error?.message ?? String(error)}`)
    }
    try {
      ctx.emit?.('api-session/removed', id)
    } catch {
      // The record is already in the recycle bin; a refresh still drops it from the list.
    }
    return {
      sessionId: id,
      deleted: true,
      trashPath: destination,
      ...(workspaceTrashPath !== null
        ? { workspaceDeleted: true, workspacePath: workspaceRoot, workspaceTrashPath }
        : { workspaceDeleted: false }),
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

  return { list, detail, rename, refreshTitle, archiveSession, unarchiveSession, deleteSession, split }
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
