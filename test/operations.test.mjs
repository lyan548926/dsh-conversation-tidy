import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { createOperations } from '../lib/operations.js'
import { resolveTidyConfig } from '../lib/title-core.js'

const sourceEvents = [
  { seq: 0, type: 'user/message', time: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] } },
  { seq: 1, type: 'assistant/message', time: 2, data: { role: 'assistant', content: [{ type: 'text', text: 'Hello' }] } },
  { seq: 2, type: 'session/title', time: 3, data: { title: 'Greeting', messageSeqs: [0], source: { kind: 'provider', provider: 'session-title-first-prompt-llm' } } },
  { seq: 3, type: 'user/message', time: 4, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '帮我做一个关于量子计算的科普 PPT' }] } },
  { seq: 4, type: 'assistant/message', time: 5, data: { role: 'assistant', content: [{ type: 'text', text: '已开始制作' }] } },
  { seq: 5, type: 'user/message', time: 6, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '另外问一个问题，如何配置本地网络代理？' }] } },
  { seq: 6, type: 'assistant/message', time: 7, data: { role: 'assistant', content: [{ type: 'text', text: '可以这样配置' }] } },
]

const calls = { rename: [], fork: [], create: [], prompt: [], archive: [], archiveOptions: [], unarchive: [], emitted: [], stat: [], appended: [], deleted: [] }
let nextId = 0
const extraTitles = {}
const liveAgents = new Set()
const statResults = new Map()

const fakeSession = {
  id: 's1',
  requestHeader() { return { config: { provider: 'fake-provider', model: 'fake-model' } } },
  append(type, data) {
    calls.appended.push({ type, data })
    return { type, seq: ++nextId }
  },
}

const workspaces = [{ id: 'w1', title: 'Work', sessionIds: ['s1'] }]
const archived = []

const ctx = {
  sessionController: {
    async list() {
      return {
        items: [{
          sessionId: 's1',
          updatedAt: 1000,
          running: false,
          blank: false,
          cwd: 'C:\\work',
          projections: { values: { title: 'Greeting' } },
        }],
      }
    },
    async rename(request) {
      calls.rename.push(request)
      return { title: request.title, seq: ++nextId }
    },
    async fork(request) {
      calls.fork.push(request)
      return { sessionId: 'a1' }
    },
    async create(request) {
      calls.create.push(request)
      return { sessionId: 'b1' }
    },
    async prompt(request, signal) {
      calls.prompt.push({ request, hasSignal: signal !== undefined })
      return { accepted: true }
    },
    async resolveAgent(sessionId) {
      if (sessionId !== 's1') return { error: { message: 'not found' } }
      return { agent: { id: 's1', session: fakeSession } }
    },
  },
  sessionQuery: {
    async listSessions() { return [{ header: { id: 's1', createdAt: 1000, cwd: 'C:\\work', isSeeded: false }, live: false, persisted: true }] },
    async readTitleSnapshots(ids) {
      return ids.map(id => ({
        status: 'fulfilled',
        sessionId: id,
        value: {
          session: { id, isSeeded: false, createdAt: 1000, cwd: 'C:\\work' },
          title: {
            title: extraTitles[id] ?? 'Greeting',
            source: {
              kind: 'provider',
              provider: id === 's6' ? 'session-title-first-prompt-llm' : id in extraTitles ? 'other-provider' : 'session-title-first-prompt-llm',
            },
            messageSeqs: [0],
          },
        },
      }))
    },
    async readSession(sessionId) {
      if (sessionId === 'bad') throw new Error('unreadable session')
      if (sessionId === 'single') {
        return {
          session: { id: sessionId, createdAt: 1000, cwd: 'C:\\work', isSeeded: false },
          events: sourceEvents.slice(0, 3),
        }
      }
      return {
        session: { id: sessionId, createdAt: 1000, cwd: 'C:\\work', isSeeded: false },
        events: sourceEvents,
      }
    },
  },
  sessionTitle: {
    get() {
      return { title: 'Greeting', source: { kind: 'provider', provider: 'session-title-first-prompt-llm' } }
    },
    rename(session, title) {
      calls.rename.push({ sessionId: session.id, title, via: 'sessionTitle' })
      return { title, eventSeq: ++nextId, messageSeqs: [], source: { kind: 'user' } }
    },
  },
  sessions: {
    async flush() {},
  },
  agents: {
    get(id) { return liveAgents.has(id) ? { id, status: 'running', session: fakeSession } : undefined },
  },
  workspaceRegistry: {
    get archivedSessionIds() { return archived.slice() },
    list() { return workspaces },
    async archiveSession(id, options) {
      calls.archive.push(id)
      calls.archiveOptions.push(options)
      archived.push(id)
    },
    async unarchiveSession(id) {
      calls.unarchive.push(id)
      const index = archived.indexOf(id)
      if (index >= 0) archived.splice(index, 1)
    },
    async deleteSession(id) {
      calls.deleted.push(id)
      const snapshot = statResults.get(id)
      const file = snapshot?.location?.path
      if (typeof file !== 'string' || !existsSync(dirname(file))) {
        const error = new Error('unknown session')
        error.name = 'WorkspaceUnknownSessionError'
        throw error
      }
      rmSync(dirname(file), { recursive: true, force: true })
      return [id]
    },
  },
  sessionPersistence: {
    async stat(id) {
      calls.stat.push(id)
      return statResults.get(id)
    },
  },
  emit(name, value) { calls.emitted.push({ name, value }) },
  agentDefaultModel: {
    currentSelection() { return { provider: 'default-provider', model: 'default-model' } },
  },
  llm: {
    async prepareCall(config) {
      return {
        config: { ...config, reasoningEffort: 'low' },
        async *stream() {
          yield { type: 'text-delta', index: 0, text: '量子计算科普' }
          yield { type: 'text-delta', index: 0, text: ' PPT' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  },
}

const config = resolveTidyConfig({})
const ops = createOperations(ctx, config)

const list = await ops.list({ includeArchived: false })
assert.equal(list.items.length, 1)
assert.equal(list.items[0].title, 'Greeting')
assert.ok(list.items[0].flags.includes('generic'))
assert.ok(list.items[0].flags.includes('old-auto'))
console.log('ok - list flags old generic title')

const detail = await ops.detail('s1')
assert.equal(detail.segments.length, 3)
assert.deepEqual(detail.segments.map(s => s.atSeq), [0, 3, 5])
assert.equal(detail.candidates.length, 1)
assert.equal(detail.candidates[0].atSeq, 5)
assert.equal(detail.recommended.atSeq, 5)
console.log('ok - detail finds the explicit topic boundary')

const recommendations = await ops.splitRecommendations({ sessionIds: ['s1', 'single', 's1', 'bad', '', 42] })
assert.equal(recommendations.items.length, 1)
assert.equal(recommendations.items[0].sessionId, 's1')
assert.equal(recommendations.items[0].candidateCount, detail.candidates.length)
assert.deepEqual(recommendations.items[0].recommended, detail.recommended)
assert.deepEqual((await ops.splitRecommendations({ sessionIds: [] })).items, [])
console.log('ok - splitRecommendations reuses detail analysis and skips unreadable or unhelpful sessions')

const refreshed = await ops.refreshTitle('s1')
assert.equal(refreshed.title, '量子计算科普 PPT')
assert.equal(refreshed.model.provider, 'fake-provider')
const requestEvent = calls.appended.find(event => event.type === 'session/title-llm-request')
assert.ok(requestEvent, 'title LLM request was logged')
assert.equal(requestEvent.data.titleProvider, 'conversation-tidy')
assert.equal(requestEvent.data.route.provider, 'fake-provider')
assert.equal(requestEvent.data.reasoningEffort, 'low')
assert.ok(requestEvent.data.messages[0].id)
assert.equal(requestEvent.data.messages[0].role, 'user')
assert.ok(calls.rename.some(entry => entry.sessionId === 's1' && entry.title === '量子计算科普 PPT'))
console.log('ok - manual title generation logs its request and renames')

Object.assign(extraTitles, {
  s2: '对话整理',
  s3: '量子计算科普',
  s4: '季度总结报告计划',
  s5: '年度市场推广计划报告',
  s6: '旧来源的短标题',
  s7: 'Login bug fix',
  s8: 'Quarterly budget review meeting',
  s9: 'Weekend farmers market photo walk',
  s10: 'Greeting',
  s11: '归档的旧标题',
})
ctx.sessionController.list = async () => ({
  items: [
    {
      sessionId: 's1',
      updatedAt: 2000,
      running: false,
      blank: false,
      cwd: 'C:\\work',
      projections: { values: { title: 'Greeting' } },
    },
    ...Object.keys(extraTitles).map((id, index) => ({
      sessionId: id,
      updatedAt: 1900 - index,
      running: false,
      blank: false,
      cwd: 'C:\\work',
      projections: { values: { title: extraTitles[id] } },
    })),
  ],
})
archived.push('s11')

calls.appended.length = 0
const profiledRefresh = await ops.refreshTitle('s1')
assert.equal(profiledRefresh.title, '量子计算科普 PPT')
const profiledRequest = calls.appended.find(event => event.type === 'session/title-llm-request')
assert.ok(profiledRequest, 'profiled title LLM request was logged')
assert.ok(
  profiledRequest.data.system.includes('aim for about 4 words in non-CJK languages or 7 CJK characters'),
  profiledRequest.data.system,
)
console.log('ok - refreshTitle sizes the new title after the other clean titles')

const originalList = ctx.sessionController.list
const originalListSessions = ctx.sessionQuery.listSessions
ctx.sessionController.list = async () => { throw new Error('list unavailable') }
ctx.sessionQuery.listSessions = async () => { throw new Error('query unavailable') }
try {
  calls.appended.length = 0
  const fallbackRefresh = await ops.refreshTitle('s1')
  assert.equal(fallbackRefresh.title, '量子计算科普 PPT')
  const fallbackRequest = calls.appended.find(event => event.type === 'session/title-llm-request')
  assert.ok(
    fallbackRequest.data.system.includes('aim for about 5 words in non-CJK languages or 10 CJK characters'),
    fallbackRequest.data.system,
  )
  console.log('ok - refreshTitle still generates a title when the title survey fails')
} finally {
  ctx.sessionController.list = originalList
  ctx.sessionQuery.listSessions = originalListSessions
}

const split = await ops.split({
  sessionId: 's1',
  atSeq: 5,
  titleA: '量子计算 PPT',
  titleB: '本地网络代理',
  archiveSource: true,
})
assert.equal(split.a.sessionId, 'a1')
assert.equal(split.b.sessionId, 'b1')
assert.equal(split.source.archived, true)
assert.equal(calls.fork[0].sessionId, 's1')
assert.equal(calls.fork[0].atSeq, 4)
assert.equal(calls.create[0].workspaceId, 'w1')
assert.ok(calls.prompt[0].request.content[0].text.includes('本地网络代理'))
assert.ok(calls.prompt[0].request.content[0].text.includes('如何配置本地网络代理'))
assert.equal(calls.prompt[0].request.mode, 'queue')
assert.equal(calls.prompt[0].hasSignal, true)
assert.deepEqual(calls.archive, ['s1'])
console.log('ok - split forks the prefix, creates the handoff conversation, archives source')

const archivedResult = await ops.archiveSession('s2')
assert.equal(archivedResult.archived, true)
assert.equal(archivedResult.stoppedActivity, false)
assert.equal(calls.archiveOptions.at(-1), undefined)
const withoutArchived = await ops.list({ includeArchived: false })
assert.ok(!withoutArchived.items.some(item => item.sessionId === 's2'))
const withArchived = await ops.list({ includeArchived: true })
assert.equal(withArchived.items.find(item => item.sessionId === 's2').archived, true)
const archiveAgain = await ops.archiveSession('s2')
assert.equal(archiveAgain.alreadyArchived, true)
assert.equal(calls.archive.filter(id => id === 's2').length, 1)
console.log('ok - archiveSession archives through the workspace registry')

const unarchivedResult = await ops.unarchiveSession('s2')
assert.equal(unarchivedResult.archived, false)
assert.ok(calls.unarchive.includes('s2'))
assert.ok(!archived.includes('s2'))
const restored = await ops.list({ includeArchived: false })
assert.ok(restored.items.some(item => item.sessionId === 's2'))
console.log('ok - unarchiveSession restores the conversation')

const realArchive = ctx.workspaceRegistry.archiveSession
ctx.workspaceRegistry.archiveSession = async (id, options) => {
  if (options?.stopActivity !== true) {
    const error = new Error(`cannot archive session '${id}': the session is active (running, tool)`)
    error.name = 'WorkspaceActiveSessionError'
    error.activity = [{ kind: 'running' }, { kind: 'tool' }]
    throw error
  }
  calls.archive.push(id)
  calls.archiveOptions.push(options)
  archived.push(id)
}
try {
  await assert.rejects(
    () => ops.archiveSession('s3'),
    error => error.code === 'conversation-tidy/active-session'
      && error.message.includes('running, tool')
      && error.message.includes('是否继续'),
  )
  const forced = await ops.archiveSession('s3', { stopActivity: true })
  assert.equal(forced.archived, true)
  assert.equal(forced.stoppedActivity, true)
  assert.deepEqual(calls.archiveOptions.at(-1), { stopActivity: true })
  console.log('ok - active archive asks to stop activity and supports a confirmed retry')
} finally {
  ctx.workspaceRegistry.archiveSession = realArchive
}

const tempHome = mkdtempSync(join(tmpdir(), 'ct-operations-'))
const delDir = join(tempHome, 'sessions', '--tmp-work--', 'del1')
mkdirSync(delDir, { recursive: true })
const delFile = join(delDir, 'session.v4.jsonl.zstd')
writeFileSync(delFile, 'fake session data')
statResults.set('del1', { location: { kind: 'jsonl', path: delFile } })

const baseList = ctx.sessionController.list
ctx.sessionController.list = async () => {
  const listed = await baseList()
  return {
    items: [
      ...listed.items,
      {
        sessionId: 'del1',
        updatedAt: 500,
        running: false,
        blank: false,
        agentAvailable: false,
        projections: { values: { title: '待删除对话' } },
      },
    ],
  }
}
try {
  const beforeDelete = await ops.list({})
  assert.equal(beforeDelete.items.find(item => item.sessionId === 'del1').agentAvailable, false)

  liveAgents.add('del1')
  await assert.rejects(
    () => ops.deleteSession('del1'),
    error => error.code === 'conversation-tidy/session-in-use',
  )
  assert.equal(calls.stat.includes('del1'), false)
  liveAgents.delete('del1')

  await assert.rejects(
    () => ops.deleteSession('ghost'),
    error => error.code === 'conversation-tidy/no-storage',
  )

  const deleted = await ops.deleteSession('del1', new AbortController().signal)
  assert.equal(deleted.deleted, true)
  assert.deepEqual(deleted.deletedSessionIds, ['del1'])
  assert.equal(deleted.workspacePath, null)
  assert.equal(deleted.workspaceDeleted, false)
  assert.equal(deleted.workspaceRetainedReason, 'no-workspace')
  assert.equal(existsSync(delDir), false)
  assert.equal(existsSync(join(tempHome, 'conversation-tidy-trash')), false)
  assert.ok(calls.deleted.includes('del1'))
  assert.ok(calls.emitted.some(entry => entry.name === 'api-session/removed' && entry.value === 'del1'))

  await assert.rejects(
    () => ops.deleteSession('del1'),
    error => error.code === 'conversation-tidy/not-found',
  )
  console.log('ok - deleteSession guards live conversations and permanently removes cold session files without a recycle bin')
} finally {
  rmSync(tempHome, { recursive: true, force: true })
}

{
  const dataHome = mkdtempSync(join(tmpdir(), 'ct-delete-data-'))
  const workspaceHome = mkdtempSync(join(tmpdir(), 'ct-delete-ws-'))
  const extras = []
  const previousList = ctx.sessionController.list
  const previousWorkspaceCount = workspaces.length
  ctx.sessionController.list = async () => {
    const listed = await previousList()
    return { items: [...listed.items, ...extras] }
  }
  const makeSession = (id) => {
    const dir = join(dataHome, 'sessions', '--tmp-work--', id)
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'session.v4.jsonl.zstd')
    writeFileSync(file, 'fake session data')
    statResults.set(id, { location: { kind: 'jsonl', path: file } })
    return { id, dir }
  }
  const makeWorkspace = (name) => {
    const dir = join(workspaceHome, name)
    mkdirSync(join(dir, 'nested'), { recursive: true })
    writeFileSync(join(dir, 'notes.txt'), 'hello')
    writeFileSync(join(dir, 'nested', 'deep.txt'), 'world')
    return dir
  }
  const item = (sessionId, cwd, extra = {}) => ({
    sessionId, updatedAt: 500, running: false, blank: false, agentAvailable: false,
    cwd, projections: { values: { title: `对话 ${sessionId}` } }, ...extra,
  })
  try {
    const target = makeSession('delws')
    const targetWs = makeWorkspace('project')
    extras.push(item('delws', 'C:\\fallback', {
      projections: { values: { title: '连带文件删除', workingDirectory: targetWs } },
    }))
    const listed = await ops.list({})
    assert.equal(listed.items.find(entry => entry.sessionId === 'delws').cwd, targetWs)
    const result = await ops.deleteSession('delws')
    assert.equal(result.deleted, true)
    assert.deepEqual(result.deletedSessionIds, ['delws'])
    assert.equal(result.workspaceDeleted, true)
    assert.equal(result.workspaceRetainedReason, undefined)
    assert.equal(result.workspacePath, resolve(targetWs))
    assert.equal(existsSync(targetWs), false)
    assert.equal(existsSync(target.dir), false)
    assert.equal(existsSync(join(targetWs, 'notes.txt')), false)
    assert.equal(existsSync(join(dataHome, 'conversation-tidy-trash')), false)
    extras.length = 0

    const sharedA = makeSession('sharedA')
    const sharedB = makeSession('sharedB')
    const sharedWs = makeWorkspace('shared-project')
    extras.push(item('sharedA', sharedWs), item('sharedB', sharedWs))
    workspaces.push({ id: 'w-shared', title: 'Shared Project', path: sharedWs, sessionIds: ['sharedA', 'sharedB'] })
    liveAgents.add('sharedB')
    const sharedResult = await ops.deleteSession('sharedA')
    assert.equal(sharedResult.deleted, true)
    assert.equal(sharedResult.workspaceDeleted, false)
    assert.equal(sharedResult.workspaceRetainedReason, 'shared')
    assert.equal(sharedResult.workspacePath, resolve(sharedWs))
    assert.ok(existsSync(join(sharedWs, 'notes.txt')))
    assert.equal(existsSync(sharedA.dir), false)
    assert.ok(existsSync(sharedB.dir))
    assert.ok(existsSync(sharedWs))
    liveAgents.delete('sharedB')
    extras.length = 0

    const nestA = makeSession('nestA')
    const nestB = makeSession('nestB')
    const nestWs = makeWorkspace('nested-project')
    extras.push(item('nestA', nestWs), item('nestB', join(nestWs, 'nested')))
    const nestedResult = await ops.deleteSession('nestA')
    assert.equal(nestedResult.workspaceDeleted, false)
    assert.equal(nestedResult.workspaceRetainedReason, 'shared')
    assert.ok(existsSync(join(nestWs, 'notes.txt')))
    assert.equal(existsSync(nestA.dir), false)
    assert.ok(existsSync(nestB.dir))
    extras.length = 0

    const registeredSession = makeSession('regsess')
    const registeredWs = makeWorkspace('registered-project')
    workspaces.push({ id: 'w-reg', title: 'Registered Project', path: registeredWs, sessionIds: [] })
    extras.push(item('regsess', registeredWs))
    const registeredResult = await ops.deleteSession('regsess')
    assert.equal(registeredResult.workspaceDeleted, false)
    assert.equal(registeredResult.workspaceRetainedReason, 'shared')
    assert.ok(existsSync(join(registeredWs, 'notes.txt')))
    assert.equal(existsSync(registeredSession.dir), false)
    extras.length = 0

    const unsafe = makeSession('delhome')
    extras.push(item('delhome', homedir()))
    const unsafeResult = await ops.deleteSession('delhome')
    assert.equal(unsafeResult.deleted, true)
    assert.equal(unsafeResult.workspaceDeleted, false)
    assert.equal(unsafeResult.workspaceRetainedReason, 'unsafe')
    assert.ok(existsSync(homedir()))
    assert.equal(existsSync(unsafe.dir), false)
    extras.length = 0

    const missing = makeSession('delmissing')
    extras.push(item('delmissing', join(workspaceHome, 'does-not-exist')))
    const missingResult = await ops.deleteSession('delmissing')
    assert.equal(missingResult.deleted, true)
    assert.equal(missingResult.workspaceDeleted, false)
    assert.equal(missingResult.workspaceRetainedReason, 'missing')
    assert.equal(existsSync(missing.dir), false)
    extras.length = 0

    const errorSession = makeSession('delerr')
    extras.push(item('delerr', undefined))
    const realRegistryDelete = ctx.workspaceRegistry.deleteSession
    ctx.workspaceRegistry.deleteSession = async () => {
      const error = new Error('not supported')
      error.name = 'WorkspaceSessionDeleteUnsupportedError'
      throw error
    }
    try {
      await assert.rejects(
        () => ops.deleteSession('delerr'),
        error => error.code === 'conversation-tidy/storage-unsupported',
      )
      assert.ok(existsSync(errorSession.dir))
    } finally {
      ctx.workspaceRegistry.deleteSession = realRegistryDelete
      extras.length = 0
    }

    const treeRoot = makeSession('tree')
    const treeChild = makeSession('tree-child')
    extras.push(item('tree', undefined))
    const emittedBeforeTree = calls.emitted.length
    ctx.workspaceRegistry.deleteSession = async () => {
      rmSync(treeRoot.dir, { recursive: true, force: true })
      rmSync(treeChild.dir, { recursive: true, force: true })
      return ['tree', 'tree-child']
    }
    try {
      const treeResult = await ops.deleteSession('tree')
      assert.deepEqual(treeResult.deletedSessionIds, ['tree', 'tree-child'])
      const newlyEmitted = calls.emitted.slice(emittedBeforeTree)
      assert.ok(newlyEmitted.some(entry => entry.value === 'tree'))
      assert.ok(newlyEmitted.some(entry => entry.value === 'tree-child'))
      assert.equal(existsSync(treeRoot.dir), false)
      assert.equal(existsSync(treeChild.dir), false)
    } finally {
      ctx.workspaceRegistry.deleteSession = realRegistryDelete
      extras.length = 0
    }

    const fallbackRoot = makeSession('fb-root')
    const fallbackChild = makeSession('fb-child')
    extras.push(item('fb-root', undefined))
    const realListSessions = ctx.sessionQuery.listSessions
    delete ctx.workspaceRegistry.deleteSession
    ctx.sessionQuery.listSessions = async () => [
      ...(await realListSessions()),
      { header: { id: 'fb-root', createdAt: 1000, cwd: 'C:\\work', isSeeded: false }, live: false, persisted: true },
      { header: { id: 'fb-child', createdAt: 1000, cwd: 'C:\\work', isSeeded: false, parentSession: 'fb-root' }, live: false, persisted: true },
    ]
    const reservations = []
    ctx.sessionPersistence.reserveDeletion = async (id) => {
      reservations.push(`reserve:${id}`)
      return {
        async delete() {
          reservations.push(`delete:${id}`)
          const snapshot = statResults.get(id)
          rmSync(dirname(snapshot.location.path), { recursive: true, force: true })
        },
        async release() { reservations.push(`release:${id}`) },
      }
    }
    try {
      const fallbackResult = await ops.deleteSession('fb-root')
      assert.deepEqual(fallbackResult.deletedSessionIds, ['fb-child', 'fb-root'])
      assert.deepEqual(reservations, [
        'reserve:fb-child', 'reserve:fb-root', 'delete:fb-child', 'delete:fb-root',
      ])
      assert.equal(existsSync(fallbackRoot.dir), false)
      assert.equal(existsSync(fallbackChild.dir), false)
    } finally {
      ctx.workspaceRegistry.deleteSession = realRegistryDelete
      ctx.sessionQuery.listSessions = realListSessions
      delete ctx.sessionPersistence.reserveDeletion
      extras.length = 0
    }
    console.log('ok - deleteSession permanently removes exclusive workspaces and preserves shared, nested-shared, registered, unsafe or missing paths')
    console.log('ok - deletion maps registry errors, reports descendant ids, and reserves descendants on older hosts')
  } finally {
    liveAgents.delete('sharedB')
    workspaces.length = previousWorkspaceCount
    ctx.sessionController.list = previousList
    rmSync(dataHome, { recursive: true, force: true })
    rmSync(workspaceHome, { recursive: true, force: true })
  }
}

console.log('\nall operations tests passed')
