import assert from 'node:assert/strict'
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

const calls = { rename: [], fork: [], create: [], prompt: [], archive: [], appended: [] }
let nextId = 0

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
          title: { title: 'Greeting', source: { kind: 'provider', provider: 'session-title-first-prompt-llm' }, messageSeqs: [0] },
        },
      }))
    },
    async readSession(sessionId) {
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
    get() { return undefined },
  },
  workspaceRegistry: {
    get archivedSessionIds() { return archived.slice() },
    list() { return workspaces },
    async archiveSession(id) { calls.archive.push(id); archived.push(id) },
  },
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

console.log('\nall operations tests passed')
