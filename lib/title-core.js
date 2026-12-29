/**
 * Title generation shared by the automatic title provider and the manual
 * "generate title" action.
 *
 * This module deliberately imports no DSH package: local plugin checkouts cannot
 * rely on bare specifiers resolving from the DSH installation. It uses only the
 * Host services on ctx (sessionTitle and llm) and logs title LLM requests in the
 * same `session/title-llm-request` format the shipped title executor uses.
 */
import { randomUUID } from 'node:crypto'
import {
  countCjkCharacters,
  countLatinWords,
  isSubstantivePrompt,
  normalizeWhitespace,
  utf8Bytes,
} from './text.js'

export const PROVIDER_ID = 'conversation-tidy'

function positiveInteger(value, fallback, name) {
  const resolved = value ?? fallback
  if (!Number.isInteger(resolved) || resolved <= 0) {
    throw new Error(`conversation-tidy: ${name} must be a positive integer`)
  }
  return resolved
}

/** Resolve and validate this plugin's title and handoff settings. */
export function resolveTidyConfig(raw = {}) {
  const input = raw ?? {}
  const cadence = input.titleCadence ?? 'all-prompts'
  if (cadence !== 'all-prompts' && cadence !== 'first-prompt') {
    throw new Error('conversation-tidy: titleCadence must be "all-prompts" or "first-prompt"')
  }
  const provider = input.provider
  const model = input.model
  if ((provider === undefined) !== (model === undefined)) {
    throw new Error('conversation-tidy: provider and model must be supplied together')
  }
  if (provider !== undefined && (typeof provider !== 'string' || provider.length === 0
    || typeof model !== 'string' || model.length === 0)) {
    throw new Error('conversation-tidy: provider and model must be non-empty strings')
  }
  const title = {
    maxInputBytes: positiveInteger(input.maxInputBytes, 98304, 'maxInputBytes'),
    maxOutputTokens: positiveInteger(input.maxOutputTokens, 4096, 'maxOutputTokens'),
    timeoutMs: positiveInteger(input.timeoutMs, 60000, 'timeoutMs'),
    targetWords: positiveInteger(input.targetWords, 5, 'targetWords'),
    targetCjkCharacters: positiveInteger(input.targetCjkCharacters, 10, 'targetCjkCharacters'),
    ...(provider === undefined ? {} : { provider, model }),
  }
  return {
    title,
    cadence,
    maxHandoffChars: positiveInteger(input.maxHandoffChars, 30000, 'maxHandoffChars'),
  }
}

function systemPrompt(config, hasCurrentTitle) {
  return [
    'Create a concise title that summarizes the main topic or task of an AI assistant conversation from the supplied human messages.',
    'Return only the title on one line, in plain text of the natural language, with no quotes, prefix, explanation, Markdown, XML, or terminal control codes. No code is allowed.',
    'Name the main topic or task of the conversation, not a greeting, filler, acknowledgement, or a single passing detail.',
    'Use the language of the messages.',
    `Keep the title short: aim for about ${config.targetWords} words in non-CJK languages or ${config.targetCjkCharacters} CJK characters. Never exceed 10 CJK characters or 6 words. Match the typical length of the other conversation titles as closely as possible.`,
    'If the messages give little to name, return a short best-effort title such as "Greeting" instead of explaining.',
    ...hasCurrentTitle ? [
      'An existing title is supplied as currentTitle. If it still accurately describes the main topic or task, return it exactly unchanged.',
      'Follow-up questions, details within the same topic, acknowledgements such as "thanks", and requests to continue do not by themselves justify a title change.',
      'Do not reword, polish, shorten, or replace synonyms in an adequate title. Keeping its exact wording takes priority over the target length.',
      'Change the title only when the messages materially change or expand the main topic or task so that the existing title is no longer accurate.',
    ] : [],
  ].join('\n')
}

function frameMessages(messages, currentTitle) {
  const items = messages.map(message => ({ seq: message.seq, text: message.text }))
  if (currentTitle !== undefined) {
    return `Update the session title from this JSON object:\n${JSON.stringify({ currentTitle, messages: items })}`
  }
  return `Generate the session title from this JSON array of human messages:\n${JSON.stringify(items)}`
}

/** Keep the first substantive message and as many recent messages as fit. */
function fitMessages(messages, config, currentTitle) {
  const all = messages.map(message => ({ seq: message.seq, text: String(message.text ?? '') }))
  if (all.length === 0) throw new Error('conversation-tidy: no user messages to title')
  let input = frameMessages(all, currentTitle)
  if (utf8Bytes(input) <= config.maxInputBytes) return { messages: all, input }

  const anchorIndex = Math.max(0, all.findIndex(message => isSubstantivePrompt(message.text)))
  const chosen = new Set([anchorIndex])
  for (let i = all.length - 1; i >= 0; i -= 1) {
    if (chosen.has(i)) continue
    const next = new Set([...chosen, i])
    const selected = all.filter((_, index) => next.has(index))
    if (utf8Bytes(frameMessages(selected, currentTitle)) <= config.maxInputBytes) chosen.add(i)
  }
  let selected = all.filter((_, index) => chosen.has(index))
  input = frameMessages(selected, currentTitle)

  if (utf8Bytes(input) > config.maxInputBytes) {
    const anchorMessage = selected.find(message => message.seq === all[anchorIndex].seq) ?? selected[0]
    const chars = Array.from(anchorMessage.text)
    let low = 0
    let high = chars.length
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      const candidate = { ...anchorMessage, text: chars.slice(0, mid).join('') }
      const trial = selected.map(message => message === anchorMessage ? candidate : message)
      if (utf8Bytes(frameMessages(trial, currentTitle)) <= config.maxInputBytes) low = mid
      else high = mid - 1
    }
    const truncated = { ...anchorMessage, text: chars.slice(0, low).join('') }
    selected = selected.map(message => message === anchorMessage ? truncated : message)
    input = frameMessages(selected, currentTitle)
  }

  if (utf8Bytes(input) > config.maxInputBytes) {
    throw new Error('conversation-tidy: title input exceeds maxInputBytes even after trimming')
  }
  return { messages: selected, input }
}

function cleanModelTitle(text) {
  let line = String(text ?? '')
    .replace(/\r\n?/gu, '\n')
    .split('\n')
    .map(item => item.trim())
    .find(item => item.length > 0) ?? ''
  line = line.replace(/^\s*(?:标题|title)\s*[:：]\s*/iu, '')
  line = line.replace(/^(?:[-*+•]|\d+[.)、])\s+/u, '')
  line = line.replace(/^[\s"'`“”‘’「」『』*_]+/u, '')
  line = line.replace(/[\s"'`“”‘’「」『』*_]+$/u, '')
  line = line.replace(/[\u0000-\u001f\u007f]+/gu, ' ').replace(/\s+/gu, ' ').trim()
  const wrapped = /^\*{1,3}(\S(?:.*\S)?)\*{1,3}$/u.exec(line)
  if (wrapped !== null && !wrapped[1].includes('*')) line = wrapped[1]
  return line.trim()
}

const TITLE_HARD_MAX_CJK = 10
const TITLE_HARD_MAX_WORDS = 6
const TRAILING_TITLE_PUNCTUATION_RE = /[\s,，。:：;；、~～\-—]+$/u

/** Keep a generated title within the plugin's short-title guardrails. */
function trimTitleToLimits(title) {
  let out = title
  if (countCjkCharacters(out) > TITLE_HARD_MAX_CJK) {
    const chars = Array.from(out)
    let count = 0
    let end = chars.length
    for (let index = 0; index < chars.length; index += 1) {
      if (countCjkCharacters(chars[index]) > 0) {
        count += 1
        if (count === TITLE_HARD_MAX_CJK) {
          end = index + 1
          break
        }
      }
    }
    out = chars.slice(0, end).join('').replace(TRAILING_TITLE_PUNCTUATION_RE, '').trim()
  }
  if (countLatinWords(out) > TITLE_HARD_MAX_WORDS) {
    const words = out.match(/\S+/gu) ?? []
    out = words.slice(0, TITLE_HARD_MAX_WORDS).join(' ').replace(TRAILING_TITLE_PUNCTUATION_RE, '').trim()
  }
  return out
}

/** Clamp a title-length profile to the ranges the prompts promise. */
function applyTitleLengthProfile(titleConfig, lengthProfile) {
  if (lengthProfile === null || typeof lengthProfile !== 'object') return titleConfig
  const next = { ...titleConfig }
  if (Number.isInteger(lengthProfile.targetCjkCharacters)) {
    next.targetCjkCharacters = Math.min(
      TITLE_HARD_MAX_CJK,
      Math.max(3, lengthProfile.targetCjkCharacters),
    )
  }
  if (Number.isInteger(lengthProfile.targetWords)) {
    next.targetWords = Math.min(
      TITLE_HARD_MAX_WORDS,
      Math.max(2, lengthProfile.targetWords),
    )
  }
  return next
}

function resolveRoute(ctx, config, request) {
  if (config.title.provider !== undefined && config.title.model !== undefined) {
    return { provider: config.title.provider, model: config.title.model }
  }
  if (request.route?.provider !== undefined && request.route?.model !== undefined) {
    return { provider: request.route.provider, model: request.route.model }
  }
  try {
    const selection = ctx.agentDefaultModel?.currentSelection?.()
    if (selection?.provider !== undefined && selection?.model !== undefined) {
      return { provider: selection.provider, model: selection.model }
    }
  } catch {
    // fall through to the explanatory error
  }
  throw new Error('conversation-tidy: no model route is available; configure provider and model together or send a message first')
}

function deadlineOf(signal, timeoutMs) {
  const controller = new AbortController()
  const cleanups = []
  const forwardAbort = () => controller.abort(signal?.reason ?? new Error('title generation aborted'))
  if (signal !== undefined) {
    if (signal.aborted) forwardAbort()
    else {
      signal.addEventListener('abort', forwardAbort, { once: true })
      cleanups.push(() => signal.removeEventListener('abort', forwardAbort))
    }
  }
  const timer = setTimeout(() => {
    const error = new Error('title generation timed out')
    error.code = 'SESSION_TITLE_TIMEOUT'
    controller.abort(error)
  }, timeoutMs)
  cleanups.push(() => clearTimeout(timer))
  return {
    signal: controller.signal,
    dispose: () => {
      for (const cleanup of cleanups) cleanup()
    },
  }
}

function deepFreezePlain(value) {
  if (Array.isArray(value)) {
    for (const item of value) deepFreezePlain(item)
    return Object.freeze(value)
  }
  if (value !== null && typeof value === 'object' && value.constructor === Object) {
    for (const child of Object.values(value)) deepFreezePlain(child)
    return Object.freeze(value)
  }
  return value
}

async function callTitleModel(ctx, config, session, messages, routeInput, currentTitle, signal, mode) {
  const anchor = mode === 'preserve'
    && currentTitle?.source?.kind === 'provider'
    && currentTitle.source.provider === PROVIDER_ID
    ? currentTitle.title
    : undefined
  const system = systemPrompt(config.title, anchor !== undefined)
  const { messages: selected, input } = fitMessages(messages, config.title, anchor)
  const route = resolveRoute(ctx, config, { route: routeInput })
  const messageSeqs = selected.map(message => message.seq)
  const userMessage = deepFreezePlain({
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text: input }],
    source: { kind: 'dsh-session-title-llm' },
  })
  const deadline = deadlineOf(signal, config.title.timeoutMs)
  try {
    const call = await ctx.llm.prepareCall(
      { provider: route.provider, model: route.model, maxTokens: config.title.maxOutputTokens },
      deadline.signal,
      (controls, model) => {
        const effort = model?.reasoning?.efforts?.[0]?.id
        return effort === undefined ? controls : { ...controls, reasoningEffort: effort }
      },
    )
    session.append('session/title-llm-request', {
      titleProvider: PROVIDER_ID,
      messageSeqs,
      route: { provider: route.provider, model: route.model },
      system,
      messages: [userMessage],
      maxTokens: config.title.maxOutputTokens,
      ...(call.config?.reasoningEffort === undefined ? {} : { reasoningEffort: call.config.reasoningEffort }),
    })
    const options = {
      ...call.config,
      messages: [userMessage],
      system,
      sessionId: session.id,
      purpose: 'session-title',
      signal: deadline.signal,
    }
    let text = ''
    let sawDeltaText = false
    const blockTexts = []
    let sawToolCall = false
    let finish
    for await (const chunk of call.stream(options)) {
      if (chunk.type === 'text-delta') {
        text += chunk.text
        sawDeltaText = true
      } else if (chunk.type === 'tool-call-delta') {
        sawToolCall = true
      } else if (chunk.type === 'block-start' && chunk.blockType === 'tool-call') {
        sawToolCall = true
      } else if (chunk.type === 'block-end') {
        const block = chunk.block
        if (block?.type === 'tool-call') sawToolCall = true
        else if (block?.type === 'text' && typeof block.text === 'string') blockTexts.push(block.text)
      } else if (chunk.type === 'finish') {
        finish = chunk.reason
      }
    }
    if (finish === undefined) throw new Error('title generation ended without a finish reason')
    if (finish.kind === 'error' || finish.kind === 'aborted') {
      throw new Error(finish.failure?.message ?? 'title generation failed')
    }
    if (finish.kind === 'tool-calls') throw new Error('title output must contain text only')
    if (finish.kind === 'max-tokens') throw new Error('title output reached the output token limit')
    if (finish.kind !== 'stop') throw new Error(`unexpected title finish: ${String(finish.kind)}`)
    if (sawToolCall) throw new Error('title output must contain text only')
    const rawText = sawDeltaText ? text : blockTexts.join('')
    const cleaned = cleanModelTitle(rawText)
    const title = trimTitleToLimits(cleaned)
    if (title.length === 0) throw new Error('title model produced no text')
    return {
      title,
      messageSeqs,
      model: { provider: route.provider, model: route.model },
    }
  } catch (error) {
    if (deadline.signal.aborted && deadline.signal.reason instanceof Error) throw deadline.signal.reason
    throw error
  } finally {
    deadline.dispose()
  }
}

/** DSH session-title provider registration value. */
export function createTitleProvider(ctx, config) {
  return {
    id: PROVIDER_ID,
    automatic: config.cadence,
    generate(request) {
      return callTitleModel(
        ctx,
        config,
        request.session,
        request.messages,
        request.route,
        request.currentTitle,
        request.signal,
        'preserve',
      )
    },
  }
}

/**
 * Manual title generation with a fresh prompt (never anchored to the old title).
 * `request.lengthProfile` (optional) overrides only the target lengths so the
 * new title can match the other conversations without changing other settings.
 * Accept the result through ctx.sessionTitle.rename().
 */
export function generateFreshTitle(ctx, config, request) {
  const titleConfig = applyTitleLengthProfile(config.title, request.lengthProfile)
  return callTitleModel(
    ctx,
    { ...config, title: titleConfig },
    request.session,
    request.messages,
    request.route,
    request.currentTitle,
    request.signal,
    'fresh',
  )
}

export { cleanModelTitle, normalizeWhitespace, trimTitleToLimits }
