import assert from 'node:assert/strict'
import {
  createTitleProvider,
  generateFreshTitle,
  resolveTidyConfig,
  trimTitleToLimits,
} from '../lib/title-core.js'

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

console.log('ok - trimming enforces the hard title limits')
assert.equal(trimTitleToLimits('量子计算科普'), '量子计算科普')
assert.equal(trimTitleToLimits('量子计算科普与实践指南'), '量子计算科普与实践指')
assert.equal(trimTitleToLimits('One two three four five six'), 'One two three four five six')
assert.equal(trimTitleToLimits('One two three four five six, seven'), 'One two three four five six')
assert.equal(trimTitleToLimits('Hello world'), 'Hello world')

appended.length = 0
const profiled = await generateFreshTitle(ctx, config, {
  ...request,
  lengthProfile: { targetCjkCharacters: 5, targetWords: 3 },
})
assert.equal(profiled.title, '标题结果')
const profiledEvent = appended.find(event => event.type === 'session/title-llm-request')
assert.ok(profiledEvent)
assert.ok(profiledEvent.data.system.includes('aim for about 3 words in non-CJK languages or 5 CJK characters'))
assert.ok(profiledEvent.data.system.includes('Never exceed 10 CJK characters or 6 words'))
console.log('ok - fresh titles use the supplied length profile')

appended.length = 0
await generateFreshTitle(ctx, config, {
  ...request,
  lengthProfile: { targetCjkCharacters: 99, targetWords: 99 },
})
const clampedEvent = appended.find(event => event.type === 'session/title-llm-request')
assert.ok(clampedEvent.data.system.includes('aim for about 6 words in non-CJK languages or 10 CJK characters'))
console.log('ok - length profile values are clamped to the supported ranges')

const longContext = {
  agentDefaultModel: ctx.agentDefaultModel,
  llm: {
    async prepareCall(prepared) {
      return {
        config: prepared,
        async *stream() {
          yield { type: 'text-delta', index: 0, text: 'One two three four five six seven eight' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  },
}
const longResult = await generateFreshTitle(longContext, config, {
  ...request,
  currentTitle: undefined,
})
assert.equal(longResult.title, 'One two three four five six')
const shortResult = await generateFreshTitle({
  ...longContext,
  llm: {
    async prepareCall(prepared) {
      return {
        config: prepared,
        async *stream() {
          yield { type: 'text-delta', index: 0, text: '量子计算科普与实践指南与行业趋势分析' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  },
}, config, { ...request, currentTitle: undefined })
assert.equal(shortResult.title, '量子计算科普与实践指')
console.log('ok - long model output is trimmed to the hard limits')

console.log('\ntitle provider tests passed')
