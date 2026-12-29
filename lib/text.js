/**
 * Pure text helpers for the conversation organizer.
 * No DSH imports: this module also runs in the plain Node syntax/unit checks.
 */

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/u
const CJK_RUN_RE = /[\u3400-\u9fff\uf900-\ufaff]+/gu
const LATIN_WORD_RE = /[a-z][a-z0-9]{2,}/gu
const NUMBER_RE = /\d{2,}/gu

const GREETING_SET = new Set([
  'hi', 'hello', 'hey', 'greetings', 'hithere', 'hellothere', 'goodmorning',
  'goodafternoon', 'goodevening', '你好', '您好', '嗨', '哈喽', '哈啰', '喂',
  '在吗', '在不在', '早上好', '上午好', '中午好', '下午好', '晚上好', '早安',
  '午安', '晚安', '初次见面', '多多指教',
])

const CONTINUATION_RE = /^(?:(?:好的?|行|嗯+|可以|继续|接着|然后|谢谢|感谢|多谢|收到|明白|知道了|了解|没问题|辛苦了?|okay|ok|yes|yep|sure|thanks?|thankyou|continue|goon|goahead|next|proceed|done|great|good|soundsgood|fine|keepgoing)(?:吧|啊|呀|呢|哦|了)?)+$/iu
const CONTINUATION_PARTICLES_RE = /^(?:继续|接着|好的?|嗯+|谢谢|ok|okay|yes|sure|thanks|continue|next|goon|proceed|done)+$/iu

const GENERIC_TITLE_RE = /^(?:greetings?|general\s+greeting|hello|hi|hey|new\s+session|new\s+chat|untitled|conversation|chat|question|general|test|testing|你好|您好|嗨|哈喽|在吗|新会话|新对话|未命名|未命名对话|对话|聊天|问题|测试|通用|开始|初次见面|问候)$/iu

const RAW_PROMPT_RE = /^(?:你是|你是一个|你作为|你的任务|你到底|请帮我|请帮忙|请你|请|帮我|帮忙|麻烦你|麻烦帮我|给我|我想|我要|我需要|你能不能|你能|你可以|能不能帮我|能不能|可以帮我|可以帮|做一个|写一个|生成一个|设计一个|开发一个|实现一个|please\b|can you\b|could you\b|would you\b|help me\b|i want\b|i need\b|write\b|create\b|make\b|build\b|design\b|develop\b|implement\b|explain\b|find\b|search\b)/iu

const RAW_MARKER_RE = /(?:https?:\/\/|www\.|[A-Za-z]:\\|\\\\|\.pptx\b|\.docx\b|\.pdf\b|\.zip\b|\.xlsx\b|\.md\b|(^|\s)@(?:"[^"]+"|\S+)|^\/[a-z][\w-]*)/iu

const TOPIC_CUE_RE = /(?:换个话题|换一个话题|另一个问题|还有一个问题|另外问|另外|顺便问|顺便说一下|不相关| unrelated|new\s+topic|another\s+question|different\s+question|by\s+the\s+way|switch\s+topic|change\s+topic)/iu

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'has', 'had',
  'you', 'your', 'are', 'was', 'were', 'will', 'would', 'could', 'should',
  'can', 'not', 'but', 'what', 'when', 'where', 'which', 'who', 'why', 'how',
  'please', 'help', 'need', 'want', 'make', 'made', 'use', 'using', 'into',
  'about', 'then', 'there', 'here', 'they', 'them', 'their', 'its', 'our',
  'our', 'out', 'all', 'any', 'some', 'more', 'most', 'very', 'just', 'also',
  'one', 'two', 'new', 'now', 'like', 'get', 'got', 'let', 'lets', 'ok',
  'okay', 'yes', 'thanks', 'thank', 'continue', 'next', 'done', 'good',
  '帮我', '一下', '这个', '那个', '可以', '什么', '怎么', '如何', '为什么',
  '一个', '我想', '我要', '不要', '然后', '现在', '继续', '问题', '请问',
  '谢谢', '如果', '但是', '因为', '所以', '这些', '那些', '时候', '已经',
  '还是', '就是', '不是', '我们', '你们', '他们', '没有', '东西', '帮忙',
  '看看', '能否', '请你', '麻烦', '或者', '以及', '关于', '进行', '需要',
  '应该', '可能', '自己', '一下下', '这样子', '那个的话',
])

/** Collapse all whitespace to single spaces and trim. */
export function normalizeWhitespace(value) {
  return String(value ?? '').replace(/\s+/gu, ' ').trim()
}

/** Number of Unicode code points. */
export function codePointLength(value) {
  return Array.from(String(value ?? '')).length
}

/** UTF-8 byte length without relying on Buffer. */
export function utf8Bytes(value) {
  let bytes = 0
  for (const ch of String(value ?? '')) {
    const cp = ch.codePointAt(0)
    bytes += cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4
  }
  return bytes
}

/** Truncate to at most maxBytes UTF-8 bytes without splitting a code point. */
export function truncateUtf8(value, maxBytes) {
  let out = ''
  let bytes = 0
  for (const ch of String(value ?? '')) {
    const size = utf8Bytes(ch)
    if (bytes + size > maxBytes) break
    out += ch
    bytes += size
  }
  return out
}

function stripOuterQuotesAndMarkup(value) {
  let text = String(value ?? '')
  text = text.replace(/^\s*(?:[-*+•]|\d+[.)、])\s+/u, '')
  text = text.replace(/^[\s"'`“”‘’「」『』《》]+/u, '')
  text = text.replace(/[\s"'`“”‘’「」『』]+$/u, '')
  return text.trim()
}

function replaceUrl(match) {
  try {
    const clean = match.replace(/[),.;!?，。；、）】]+$/u, '')
    const url = new URL(clean)
    const parts = url.pathname.split('/').filter(Boolean)
    const last = parts.at(-1)?.replace(/\.git$/u, '')
    if (last !== undefined && last.length > 0) return last
    return url.hostname.replace(/^www\./u, '')
  } catch {
    return ''
  }
}

/** Remove markup, links and local paths that make titles unreadable. */
function stripTitleNoise(value) {
  let text = String(value ?? '')
  text = text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/giu, ' ')
  text = text.replace(/```[\s\S]*?```/gu, ' ')
  text = text.replace(/<\/?[a-z][^>]*>/giu, ' ')
  text = text.replace(/https?:\/\/[^\s，。；、）】]+/giu, replaceUrl)
  text = text.replace(/[A-Za-z]:\\[^\s，。；、,;]+/gu, ' ')
  text = text.replace(/(^|\s)@(?:"[^"]{1,500}"|\S{1,500})/gu, ' ')
  text = text.replace(/(^|\s)\/(?:Users|home|tmp|var|opt)\/[^\s，。；、]+/gu, ' ')
  return text
}

/** Lowercase compact form used by full-phrase acknowledgements. */
function compactPhrase(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
}

/** True when the entire prompt is a greeting. */
export function isGenericGreeting(value) {
  const compact = compactPhrase(value)
  if (compact.length === 0) return false
  if (GREETING_SET.has(compact)) return true
  return /^(?:hi|hello|hey|greetings|hithere|hellothere)(?:呀|啊|哦|呢|~)?$/iu.test(compact)
}

/** True when the entire prompt is an acknowledgement or continuation. */
export function isContinuationPrompt(value) {
  const compact = compactPhrase(value)
  if (compact.length === 0) return false
  return CONTINUATION_RE.test(compact) || CONTINUATION_PARTICLES_RE.test(compact)
}

/** True when the prompt carries an actual topic or task. */
export function isSubstantivePrompt(value) {
  const text = normalizeWhitespace(value)
  if (codePointLength(text) < 2) return false
  if (isGenericGreeting(text)) return false
  if (isContinuationPrompt(text)) return false
  return true
}

/** True when the prompt explicitly announces a new topic/question. */
export function looksLikeTopicShiftCue(value) {
  return TOPIC_CUE_RE.test(String(value ?? ''))
}

const FILLER_PREFIXES = [
  'hi there', 'hello there', 'good morning', 'good afternoon', 'good evening',
  'please help me to', 'please help me', 'can you help me', 'could you help me',
  'would you help me', 'i would like to', "i'd like to", 'i want you to',
  'i need you to', 'help me to', 'help me', 'can you', 'could you', 'would you',
  'please', 'pls', 'plz', 'let me', "let's", 'lets',
  '你好请问', '您好请问', '请问一下', '麻烦帮我', '麻烦你帮我', '麻烦你', '麻烦',
  '请帮我', '请帮忙', '请你帮我', '请你', '请问', '请',
  '帮我', '帮忙', '给我', '我想请你', '我想让你', '我想',
  '我要请你', '我要', '我需要你', '我需要', '能不能帮我做', '能不能帮我', '能不能',
  '可以帮我做', '可以帮我', '可以帮', '你能不能帮我', '你能不能', '你能帮我',
  '你能', '你可以帮我', '你可以', '能否帮我', '能否',
  '你的任务是', '你的任务', '你是一个', '你是', '你作为',
  '任务目标是', '任务是', '任务：', '任务', '做一个', '写一个', '生成一个',
  '设计一个', '开发一个', '实现一个', '做一下', '写一下', '出一个',
]

/** Strip request filler words from the beginning, repeatedly. */
function stripFillerPrefixes(value) {
  let text = String(value ?? '').trim()
  for (let round = 0; round < 8; round += 1) {
    const lower = text.toLowerCase()
    let matched = false
    for (const prefix of FILLER_PREFIXES) {
      if (!lower.startsWith(prefix)) continue
      text = text.slice(prefix.length).replace(/^[\s,，。:：;；、!！?？~～\-—]+/u, '')
      matched = true
      break
    }
    if (!matched) break
  }
  return text.trim()
}

/** First line or sentence of a prompt, without structural noise. */
function firstSentence(value) {
  const raw = String(value ?? '').replace(/\r\n?/gu, '\n').trim()
  if (raw.length === 0) return ''
  const lines = raw.split('\n').map(line => line.trim()).filter(Boolean)
  const first = lines[0] ?? raw
  let cut = first.length
  for (const ch of ['。', '！', '？', '!', '?', '；', ';', '\n']) {
    const index = first.indexOf(ch)
    if (index > 0 && index < cut) cut = index
  }
  return first.slice(0, cut).trim()
}

const SLASH_TITLES = new Map([
  ['ppt-master', 'PPT 制作'],
  ['ai-paper-ppt', '论文 PPT'],
  ['nature-paper2ppt', '论文转 PPT'],
  ['nature-figure', '论文配图'],
  ['nature-writing', '论文写作'],
  ['nature-polishing', '论文润色'],
  ['deep-research', '深度研究'],
  ['academic-pipeline', '论文流水线'],
])

/** Heuristic, editable title for one human prompt. */
export function deriveTitleFromPrompt(value, fallback = '未命名对话') {
  let text = stripTitleNoise(value)

  const slash = /^\/([a-z][\w-]*)(?:\s+([\s\S]*))?$/iu.exec(text.trim())
  if (slash !== null) {
    const name = slash[1].toLowerCase()
    const mapped = SLASH_TITLES.get(name)
    if (mapped !== undefined) return mapped
    const rest = normalizeWhitespace(slash[2] ?? '')
    if (rest.length === 0) return name.replace(/-/gu, ' ')
    text = rest
  }

  text = text.replace(/\r\n?/gu, '\n').trim()
  text = stripFillerPrefixes(text)
  text = firstSentence(text)
  text = stripFillerPrefixes(text)
  text = text.replace(/\s+/gu, ' ').trim()
  text = text.replace(/^[\s,，。:：;。！？!？、~～\-—@#*]+/u, '')
  text = text.replace(/[\s,，。:：;；、~～\-—*]+$/u, '')
  text = stripOuterQuotesAndMarkup(text)

  if (text.length === 0) return fallback
  if (isGenericGreeting(text) || isContinuationPrompt(text)) return fallback
  if (GENERIC_TITLE_RE.test(text)) return fallback

  let out = truncateUtf8(text, 76)
  if (codePointLength(out) > 40) out = Array.from(out).slice(0, 40).join('')
  if (/[A-Za-z0-9]$/u.test(out) && Array.from(out).length >= 40) {
    const lastSpace = out.lastIndexOf(' ')
    if (lastSpace > Math.floor(out.length * 0.55)) out = out.slice(0, lastSpace)
  }
  out = out.replace(/[\s,，。:：;；、~～\-—]+$/u, '').trim()
  if (out.length === 0) return fallback
  return out
}

/** Pick the first substantive prompt in a side of a split. */
export function titleFromSegments(segments, fallback = '未命名对话') {
  const list = Array.isArray(segments) ? segments : []
  const substantive = list.find(segment => isSubstantivePrompt(segment.promptText))
  const chosen = substantive ?? list.find(segment => normalizeWhitespace(segment.promptText).length > 0)
  if (chosen === undefined) return fallback
  return deriveTitleFromPrompt(chosen.promptText, fallback)
}

/** True when a stored title needs a look. */
export function classifyTitle(title, sourceKind = 'provider') {
  const flags = []
  const text = normalizeWhitespace(title)
  if (text.length === 0) {
    flags.push('missing')
    return flags
  }
  if (GENERIC_TITLE_RE.test(text) || isGenericGreeting(text) || isContinuationPrompt(text)) {
    flags.push('generic')
  }
  if (RAW_PROMPT_RE.test(text) || RAW_MARKER_RE.test(text)) {
    flags.push('raw-prompt')
  }
  if (/[.…]{1,3}$/u.test(text) && codePointLength(text) >= 18) {
    flags.push('raw-prompt')
  }
  if (utf8Bytes(text) >= 72 || codePointLength(text) > 36) {
    flags.push('too-long')
  }
  if (codePointLength(text) <= 2 && !GENERIC_TITLE_RE.test(text)) {
    flags.push('too-short')
  }
  if (sourceKind === 'fallback' && isSubstantivePrompt(text) && !flags.includes('raw-prompt')) {
    // A fallback title is a safe signal to review, but not a hard defect.
    flags.push('fallback')
  }
  return [...new Set(flags)]
}

/** Truncate by Unicode code points and append an ellipsis when shortened. */
export function truncateText(value, maxCodePoints) {
  const chars = Array.from(String(value ?? ''))
  if (chars.length <= maxCodePoints) return chars.join('')
  return `${chars.slice(0, Math.max(0, maxCodePoints - 1)).join('')}…`
}

/** Topic tokens: Latin words, CJK bigrams and longer numbers, minus stop words. */
export function tokenizeTopic(value) {
  const text = String(value ?? '').toLowerCase()
  const tokens = new Set()
  for (const match of text.matchAll(LATIN_WORD_RE)) {
    const word = match[0]
    if (!STOP_WORDS.has(word)) tokens.add(word)
  }
  for (const match of text.matchAll(CJK_RUN_RE)) {
    const run = match[0]
    if (run.length === 1) {
      if (!STOP_WORDS.has(run)) tokens.add(run)
      continue
    }
    for (let i = 0; i < run.length - 1; i += 1) {
      const pair = run.slice(i, i + 2)
      if (!STOP_WORDS.has(pair)) tokens.add(pair)
    }
  }
  for (const match of text.matchAll(NUMBER_RE)) tokens.add(match[0])
  return tokens
}

function mergeTokens(target, source) {
  for (const token of source) target.add(token)
}

function addReplyTokens(target, replyText) {
  mergeTokens(target, tokenizeTopic(String(replyText ?? '').slice(0, 600)))
}

/**
 * Heuristically find likely topic boundaries between human prompts.
 * Each returned index is the first prompt segment of the second topic.
 */
export function findSplitCandidates(segments) {
  const list = Array.isArray(segments) ? segments : []
  const candidates = []
  let started = false
  let topic = new Set()

  for (let i = 0; i < list.length; i += 1) {
    const segment = list[i]
    const prompt = normalizeWhitespace(segment?.promptText)
    const reply = String(segment?.replyText ?? '')
    const promptTokens = tokenizeTopic(prompt)
    const replyTokens = tokenizeTopic(reply.slice(0, 600))

    if (!isSubstantivePrompt(prompt)) {
      if (isContinuationPrompt(prompt) || !isGenericGreeting(prompt)) addReplyTokens(topic, reply)
      continue
    }

    if (!started) {
      started = true
      mergeTokens(topic, promptTokens)
      addReplyTokens(topic, reply)
      continue
    }

    const explicit = looksLikeTopicShiftCue(prompt)
    const compare = new Set(promptTokens)
    if (compare.size < 3) mergeTokens(compare, replyTokens)
    const intersection = [...compare].filter(token => topic.has(token)).length
    const union = new Set([...topic, ...compare])
    const jaccard = union.size === 0 ? 0 : intersection / union.size
    const promptLength = codePointLength(prompt)

    let candidate = null
    if (explicit && promptLength >= 3) {
      candidate = { index: i, score: 0.95, reason: 'explicit' }
    } else if (compare.size >= 3 && topic.size >= 3 && jaccard < 0.12 && promptLength >= 6) {
      let score = 0.55 + Math.max(0, 1 - jaccard / 0.12) * 0.35
      if (promptLength >= 20) score += 0.05
      if (/[?？]/u.test(prompt)) score += 0.03
      candidate = { index: i, score: Math.min(0.95, Number(score.toFixed(2))), reason: 'topic-shift' }
    }

    if (candidate !== null) {
      candidates.push(candidate)
      topic = new Set()
      mergeTokens(topic, promptTokens)
      addReplyTokens(topic, reply)
    } else {
      mergeTokens(topic, promptTokens)
      addReplyTokens(topic, reply)
    }
  }

  return candidates
}

/** Extract the final visible assistant answer, ignoring interim tool-call steps. */
function assistantFinalText(event) {
  const data = event?.data ?? {}
  const message = data.message ?? data
  const content = message?.content
  if (!Array.isArray(content)) return ''
  if (content.some(block => block?.type === 'tool-call')) return ''
  return content
    .filter(block => block?.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
    .join('\n')
}

/**
 * Build human-prompt segments from a raw session event log.
 * Each segment starts at one `user/message` (source.kind === 'user').
 */
export function extractSegmentsFromEvents(events) {
  const list = Array.isArray(events) ? events : []
  const segments = []
  let current

  for (const event of list) {
    if (event?.type === 'user/message' && event.data?.source?.kind === 'user') {
      const content = event.data.content
      if (!Array.isArray(content)) continue
      const text = content
        .filter(block => block?.type === 'text' && typeof block.text === 'string')
        .map(block => block.text)
        .join('\n')
      if (normalizeWhitespace(text).length === 0) continue
      if (current !== undefined) {
        current.endSeq = event.seq > 0 ? event.seq - 1 : 0
        segments.push(current)
      }
      current = {
        index: segments.length,
        atSeq: event.seq,
        endSeq: event.seq,
        promptTime: event.time,
        promptText: text,
        promptPreview: '',
        replyText: '',
        replyPreview: '',
        suggestedTitle: '',
        toolCallCount: 0,
      }
      continue
    }
    if (current === undefined) continue
    if (event?.type === 'assistant/message') {
      const text = assistantFinalText(event)
      if (text.trim().length > 0) current.replyText = text
    } else if (event?.type === 'tool/call') {
      current.toolCallCount += 1
    }
    current.endSeq = event.seq
  }
  if (current !== undefined) segments.push(current)

  for (const segment of segments) {
    segment.promptPreview = truncateText(segment.promptText, 280)
    segment.replyPreview = truncateText(segment.replyText, 280)
    segment.suggestedTitle = deriveTitleFromPrompt(segment.promptText, '未命名对话')
  }
  return segments
}

function handoffBlock(segment, cap = 6000) {
  const prompt = truncateText(segment.promptText, cap)
  const reply = segment.replyText.trim().length > 0
    ? truncateText(segment.replyText, cap)
    : '（本轮主要通过工具完成，未产生文字回答。）'
  const toolNote = segment.toolCallCount > 0
    ? `\n\n（本轮包含 ${segment.toolCallCount} 次工具调用，结果未在此展开。）`
    : ''
  return `### 用户\n${prompt}\n\n### 助手\n${reply}${toolNote}`
}

/**
 * Compose the clean handoff message for the second half of a split.
 * Long histories keep the first and latest blocks and elide the middle.
 */
export function buildHandoffText({ sourceTitle, titleB, segments, maxChars = 30000 }) {
  const list = Array.isArray(segments) ? segments : []
  const budget = Math.max(1200, Number(maxChars) || 30000)
  const header = [
    `【拆分自对话《${sourceTitle || '未命名对话'}》 · 主题：${titleB || '未命名话题'}】`,
    '',
    '以下内容原属于上面的对话，现已拆分为一个独立对话。',
    '请把它当作当前对话已有的上下文继续讨论：不要重复已经回答过的内容，也不要重新询问已经解决的问题。',
    '',
    '---',
    '',
  ].join('\n')
  const footer = [
    '',
    '---',
    '',
    '请只简短确认已接上以上上下文（一两句话），然后等待用户继续提问。',
  ].join('\n')
  const blocks = list.map(segment => handoffBlock(segment))
  const bodyBudget = Math.max(400, budget - header.length - footer.length)
  const fullBody = blocks.join('\n\n')
  let body = fullBody
  let note = ''

  if (fullBody.length > bodyBudget) {
    const first = blocks[0] ?? ''
    const tail = []
    let used = Math.min(first.length, bodyBudget)
    let omitted = 0
    for (let i = blocks.length - 1; i >= 1; i -= 1) {
      const block = blocks[i]
      if (used + block.length + 2 > bodyBudget) {
        omitted = i
        break
      }
      tail.unshift(block)
      used += block.length + 2
    }
    const chosen = []
    if (first.length > 0) chosen.push(truncateText(first, Math.max(200, bodyBudget - (tail.reduce((sum, b) => sum + b.length + 2, 0)))))
    omitted = Math.max(0, blocks.length - 1 - tail.length)
    if (omitted > 0) {
      chosen.push(`…（已省略中间的 ${omitted} 轮内容；原对话已归档，可恢复查看完整记录。）…`)
    }
    chosen.push(...tail)
    body = chosen.join('\n\n')
    note = '\n（内容较长，部分已省略；原对话已归档，可恢复查看完整记录。）'
    const room = Math.max(0, budget - header.length - footer.length - note.length)
    if (body.length > room) body = truncateText(body, room)
  }

  return {
    text: `${header}${body}${note}${footer}`,
    truncated: fullBody.length > bodyBudget,
    omitted: fullBody.length > bodyBudget,
  }
}

/** Count Han characters in a title (spaces and punctuation excluded). */
export function countCjkCharacters(value) {
  const matches = String(value ?? '').match(CJK_RUN_RE)
  return matches === null ? 0 : matches.reduce((sum, run) => sum + Array.from(run).length, 0)
}

/** Count Latin letter/digit words after removing Han characters. */
export function countLatinWords(value) {
  const stripped = String(value ?? '').replace(CJK_RUN_RE, ' ')
  const matches = stripped.match(/[\p{L}\p{N}]+/gu)
  return matches === null ? 0 : matches.length
}

/** Median of a numeric list, or null when none of its values are finite. */
export function median(values) {
  const list = (Array.isArray(values) ? values : [])
    .filter(Number.isFinite)
    .slice()
    .sort((a, b) => a - b)
  if (list.length === 0) return null
  const middle = Math.floor(list.length / 2)
  return list.length % 2 === 1 ? list[middle] : (list[middle - 1] + list[middle]) / 2
}

const TITLE_QUALITY_FLAGS = new Set(['generic', 'raw-prompt', 'too-long', 'too-short', 'fallback', 'missing'])
const TITLE_MAX_CJK_CHARACTERS = 10
const TITLE_MIN_CJK_CHARACTERS = 3
const TITLE_MAX_LATIN_WORDS = 6
const TITLE_MIN_LATIN_WORDS = 2

/**
 * Suggest a target title length from the conversations that already have a
 * clean title. Other conversations' text never leaves this function; only the
 * resulting target numbers are sent to the title model.
 */
export function computeTitleLengthProfile(items, config = {}) {
  const cjk = []
  const latin = []
  for (const item of Array.isArray(items) ? items : []) {
    if (item?.archived === true) continue
    const title = normalizeWhitespace(item?.title)
    if (title.length === 0) continue
    const flags = new Set([
      ...classifyTitle(title, item?.titleSource),
      ...(Array.isArray(item?.flags) ? item.flags : []),
    ])
    if ([...flags].some(flag => TITLE_QUALITY_FLAGS.has(flag))) continue
    const cjkCount = countCjkCharacters(title)
    if (cjkCount > 0) {
      if (cjkCount >= TITLE_MIN_CJK_CHARACTERS && cjkCount <= TITLE_MAX_CJK_CHARACTERS) cjk.push(cjkCount)
      continue
    }
    const words = countLatinWords(title)
    if (words >= 1 && words <= TITLE_MAX_LATIN_WORDS) latin.push(words)
  }
  const configuredCjk = Number.isInteger(config.targetCjkCharacters)
    ? config.targetCjkCharacters
    : TITLE_MAX_CJK_CHARACTERS
  const configuredWords = Number.isInteger(config.targetWords) ? config.targetWords : 5
  const cjkTarget = cjk.length > 0
    ? Math.min(TITLE_MAX_CJK_CHARACTERS, Math.max(TITLE_MIN_CJK_CHARACTERS, Math.round(median(cjk))))
    : Math.min(TITLE_MAX_CJK_CHARACTERS, Math.max(TITLE_MIN_CJK_CHARACTERS, configuredCjk))
  let wordTarget
  if (latin.length >= 2) {
    wordTarget = Math.min(TITLE_MAX_LATIN_WORDS, Math.max(TITLE_MIN_LATIN_WORDS, Math.round(median(latin))))
  } else if (cjk.length > 0) {
    wordTarget = Math.min(TITLE_MAX_LATIN_WORDS, Math.max(TITLE_MIN_LATIN_WORDS, Math.round(cjkTarget / 2)))
  } else {
    wordTarget = Math.min(TITLE_MAX_LATIN_WORDS, Math.max(TITLE_MIN_LATIN_WORDS, configuredWords))
  }
  return {
    targetCjkCharacters: cjkTarget,
    targetWords: wordTarget,
    cjkSamples: cjk.length,
    latinSamples: latin.length,
  }
}
