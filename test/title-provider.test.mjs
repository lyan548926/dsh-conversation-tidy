import assert from 'node:assert/strict'
import { createTitleProvider, resolveTidyConfig } from '../lib/title-core.js'

const appended = []
const session = {
  id: 's1',
  append(type, data) {
    appended.push({ type, data })
    return { type, seq: appended.length }
  },
}
const ctx = {
  agentDefaultModel: { currentSelection() { return { provider: 'default', model: 'default' } } },
  llm: {
    async prepareCall(config) {
      return {
        config: { ...config, reasoningEffort: 'low' },
        async *stream() {
          yield { type: 'text-delta', index: 0, text: '标题结果' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  },
}
const config = resolveTidyConfig({ titleCadence: 'all-prompts' })
const provider = createTitleProvider(ctx, config)
assert.equal(provider.automatic, 'all-prompts')

const request = {
  session,
  messages: [
    { seq: 0, text: 'hi' },
    { seq: 10, text: '帮我做一个关于量子计算的科普 PPT' },
  ],
  route: { provider: 'fake-provider', model: 'fake-model' },
  currentTitle: { title: 'Greeting', source: { kind: 'provider', provider: 'session-title-first-prompt-llm' } },
  signal: new AbortController().signal,
}
const first = await provider.generate(request)
assert.equal(first.title, '标题结果')
assert.deepEqual(first.messageSeqs, [0, 10])
assert.equal(first.model.provider, 'fake-provider')
assert.equal(first.model.model, 'fake-model')
assert.ok(appended.length >= 1)
const firstEvent = appended.find(event => event.type === 'session/title-llm-request')
assert.ok(firstEvent)
assert.equal(firstEvent.data.titleProvider, 'conversation-tidy')
assert.ok(!firstEvent.data.system.includes('An existing title is supplied'))
assert.ok(firstEvent.data.messages[0].id)
console.log('ok - provider generation without an owned title uses a fresh prompt')

appended.length = 0
const ownTitle = {
  title: '量子计算科普',
  source: { kind: 'provider', provider: 'conversation-tidy' },
}
const second = await provider.generate({ ...request, currentTitle: ownTitle })
assert.equal(second.title, '标题结果')
const secondEvent = appended.find(event => event.type === 'session/title-llm-request')
assert.ok(secondEvent)
assert.ok(secondEvent.data.system.includes('An existing title is supplied'))
assert.ok(secondEvent.data.messages[0].content[0].text.includes('currentTitle'))
console.log('ok - provider anchors only its own prior title')

console.log('\ntitle provider tests passed')
