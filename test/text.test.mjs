import assert from 'node:assert/strict'
import * as T from '../lib/text.js'

let passed = 0
let failed = 0
function test(name, fn) {
  try {
    fn()
    passed += 1
    console.log(`ok - ${name}`)
  } catch (error) {
    failed += 1
    console.error(`FAIL - ${name}\n  ${error && error.message ? error.message : String(error)}`)
  }
}

test('plain greeting falls back', () => {
  assert.equal(T.deriveTitleFromPrompt('你好', '未命名对话'), '未命名对话')
  assert.equal(T.deriveTitleFromPrompt('hi', 'fallback'), 'fallback')
})

test('request filler is stripped from a title', () => {
  assert.equal(T.deriveTitleFromPrompt('帮我做一个对话整理的插件', 'x'), '对话整理的插件')
  assert.equal(T.deriveTitleFromPrompt('请帮我写一个季度总结', 'x'), '季度总结')
})

test('role and raw prompt prefixes are stripped', () => {
  const title = T.deriveTitleFromPrompt('你是资深构建/发布/测试基础设施审查员。仓库位于 C:\\project', 'x')
  assert.equal(title, '资深构建/发布/测试基础设施审查员')
})

test('question filler keeps the title meaningful', () => {
  assert.equal(T.deriveTitleFromPrompt('请问 C 盘为什么有很多文件夹？', 'x'), 'C 盘为什么有很多文件夹')
})

test('continuation vs substantive', () => {
  assert.equal(T.isContinuationPrompt('继续'), true)
  assert.equal(T.isContinuationPrompt('好的，继续'), true)
  assert.equal(T.isContinuationPrompt('thanks'), true)
  assert.equal(T.isContinuationPrompt('继续优化后端代码'), false)
  assert.equal(T.isSubstantivePrompt('继续优化后端代码'), true)
  assert.equal(T.isSubstantivePrompt('你好'), false)
})

test('title flags', () => {
  assert.deepEqual(T.classifyTitle('对话整理插件开发', 'provider'), [])
  assert.ok(T.classifyTitle('Greeting', 'provider').includes('generic'))
  assert.ok(T.classifyTitle('你是资深 Windows/Rust 安全审查', 'provider').includes('raw-prompt'))
  assert.ok(T.classifyTitle('你的任务：收集三角洲行动物品', 'fallback').includes('raw-prompt'))
  assert.ok(T.classifyTitle('', 'none').includes('missing'))
})

test('greeting is not treated as a topic before a real question', () => {
  const segments = [
    { promptText: 'hi', replyText: 'Hello!' },
    { promptText: '帮我优化一份关于量子计算的科普 PPT', replyText: '好的' },
    { promptText: '继续优化这份 PPT 的动画', replyText: '已调整' },
    { promptText: '帮我查一下上海今天的天气', replyText: '请打开天气应用' },
  ]
  const candidates = T.findSplitCandidates(segments)
  assert.ok(candidates.some(c => c.index === 3), JSON.stringify(candidates))
  assert.ok(!candidates.some(c => c.index === 1), JSON.stringify(candidates))
})

test('follow-ups without a topic shift are not split', () => {
  const segments = [
    { promptText: '帮我优化 PPT 的第一页排版', replyText: '已优化' },
    { promptText: '再优化一下 PPT 第二页的动画', replyText: '已调整' },
  ]
  assert.deepEqual(T.findSplitCandidates(segments), [])
})

test('explicit cue marks a split point', () => {
  const segments = [
    { promptText: '帮我优化 PPT 的排版', replyText: '已优化' },
    { promptText: '另外问一个问题，如何配置本地网络代理？', replyText: '可以这样配置' },
  ]
  const candidates = T.findSplitCandidates(segments)
  assert.ok(candidates.some(c => c.index === 1 && c.reason === 'explicit'), JSON.stringify(candidates))
})

test('segments pick the final answer and count tool calls', () => {
  const events = [
    { seq: 0, type: 'user/message', time: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '你好' }] } },
    { seq: 1, type: 'assistant/message', time: 2, data: { role: 'assistant', content: [{ type: 'reasoning', text: 'thinking' }, { type: 'text', text: '你好！' }] } },
    { seq: 2, type: 'user/message', time: 3, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '帮我做一个 PPT' }] } },
    { seq: 3, type: 'assistant/message', time: 4, data: { role: 'assistant', content: [{ type: 'tool-call', id: 'c1' }, { type: 'text', text: 'Let me check' }] } },
    { seq: 4, type: 'tool/call', time: 5, data: {} },
    { seq: 5, type: 'tool/result', time: 6, data: {} },
    { seq: 6, type: 'assistant/message', time: 7, data: { role: 'assistant', content: [{ type: 'text', text: 'PPT 已做好' }] } },
  ]
  const segments = T.extractSegmentsFromEvents(events)
  assert.equal(segments.length, 2)
  assert.equal(segments[0].promptText, '你好')
  assert.equal(segments[1].promptText, '帮我做一个 PPT')
  assert.equal(segments[1].replyText, 'PPT 已做好')
  assert.equal(segments[1].toolCallCount, 1)
  assert.equal(segments[1].atSeq, 2)
  assert.equal(segments[1].endSeq, 6)
})

test('handoff text respects the character budget', () => {
  const segments = []
  for (let i = 0; i < 8; i += 1) {
    segments.push({
      promptText: `第 ${i + 1} 轮用户提问：` + '关于量子计算和演示文稿排版的内容。'.repeat(20),
      replyText: `第 ${i + 1} 轮助手回答：` + '已完成调整。'.repeat(30),
      toolCallCount: i,
    })
  }
  const result = T.buildHandoffText({
    sourceTitle: '量子计算科普 PPT',
    titleB: '量子计算演示稿',
    segments,
    maxChars: 3000,
  })
  assert.ok(result.text.includes('拆分自对话《量子计算科普 PPT》'))
  assert.ok(result.text.includes('量子计算演示稿'))
  assert.ok(result.text.includes('请只简短确认'))
  assert.ok(result.text.length <= 3000, `length=${result.text.length}`)
  assert.equal(result.truncated, true)
})

test('title length helpers count Han characters and Latin words', () => {
  assert.equal(T.countCjkCharacters('量子计算科普 PPT'), 6)
  assert.equal(T.countCjkCharacters('Hello world'), 0)
  assert.equal(T.countLatinWords('量子计算科普 PPT'), 1)
  assert.equal(T.countLatinWords('Build a tidy plugin, please!'), 5)
  assert.equal(T.median([5, 1, 3, 2]), 2.5)
})

test('title length profile follows the median of clean titles', () => {
  const profile = T.computeTitleLengthProfile([
    { title: '对话整理', titleSource: 'user', flags: [] },
    { title: '量子计算科普', titleSource: 'provider', flags: [] },
    { title: '季度总结报告计划', titleSource: 'user', flags: [] },
    { title: '年度市场推广计划报告', titleSource: 'user', flags: [] },
    { title: '旧来源的短标题', titleSource: 'provider', flags: ['old-auto'] },
    { title: 'Login bug fix', titleSource: 'provider', flags: [] },
    { title: 'Quarterly budget review meeting', titleSource: 'user', flags: [] },
    { title: 'Weekend farmers market photo walk', titleSource: 'provider', flags: [] },
    { title: '小标题', titleSource: 'user', flags: ['generic'] },
    { title: 'Greeting', titleSource: 'provider', flags: [] },
    { title: 'hi', titleSource: 'user', flags: [] },
    { title: '这是超过十个汉字的标题', titleSource: 'provider', flags: [] },
    { title: '归档的旧标题', titleSource: 'user', archived: true, flags: [] },
  ], { targetCjkCharacters: 10, targetWords: 5 })
  assert.equal(profile.cjkSamples, 5)
  assert.equal(profile.latinSamples, 3)
  assert.equal(profile.targetCjkCharacters, 7)
  assert.equal(profile.targetWords, 4)
})

test('title length profile falls back to configured targets', () => {
  const profile = T.computeTitleLengthProfile([
    { title: 'Greeting', titleSource: 'provider' },
    { title: '测试', titleSource: 'user' },
    { title: '归档的旧标题', titleSource: 'user', archived: true },
    { title: '这是超过十个汉字的标题', titleSource: 'provider' },
  ], { targetCjkCharacters: 8, targetWords: 4 })
  assert.equal(profile.cjkSamples, 0)
  assert.equal(profile.latinSamples, 0)
  assert.equal(profile.targetCjkCharacters, 8)
  assert.equal(profile.targetWords, 4)
  const clamped = T.computeTitleLengthProfile([], { targetCjkCharacters: 99, targetWords: 99 })
  assert.equal(clamped.targetCjkCharacters, 10)
  assert.equal(clamped.targetWords, 6)
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
