/**
 * Conversation tidy — Host plugin.
 *
 * Provides:
 * - an automatic title provider that summarises all human messages
 * - a local authenticated route used by the sidebar page
 * - a model-facing tidy_conversations tool
 */
import {
  createOperations,
  formatDetail,
  formatList,
  formatSplit,
} from './lib/operations.js'
import {
  createTitleProvider,
  resolveTidyConfig,
} from './lib/title-core.js'

export const name = 'conversation-tidy'
export const ROUTE = '/api/conversation-tidy'
export const inject = [
  'agentDefaultModel',
  'agents',
  'connection',
  'llm',
  'sessionController',
  'sessionPersistence',
  'sessionProjections',
  'sessionQuery',
  'sessionTitle',
  'sessions',
  'tools',
  'workspaceRegistry',
]

function errorWithCode(message, code = 'conversation-tidy/error') {
  const error = new Error(message)
  error.code = code
  return error
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function failure(error) {
  return {
    ok: false,
    error: {
      code: error?.code ?? 'conversation-tidy/error',
      message: error?.message ?? String(error),
    },
  }
}

export function apply(ctx, config = {}) {
  const tidyConfig = resolveTidyConfig(config)

  // Replace the first-prompt provider (disabled in the bundle patch) with this
  // plugin's all-messages provider. If another provider won the race, keep the
  // organizer available and report the provider problem once at activation.
  let disposeProvider
  try {
    disposeProvider = ctx.sessionTitle.register(createTitleProvider(ctx, tidyConfig))
  } catch (error) {
    console.warn(`[conversation-tidy] automatic title provider not registered: ${error?.message ?? String(error)}`)
  }
  if (typeof disposeProvider === 'function') {
    ctx.effect(() => () => {
      Promise.resolve(disposeProvider()).catch(() => {})
    }, 'conversation-tidy: title provider')
  }
  const operations = createOperations(ctx, tidyConfig, {
    providerActive: typeof disposeProvider === 'function',
  })

  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      let body
      try {
        body = await request.json()
      } catch {
        return json(failure(errorWithCode('请求格式无效', 'conversation-tidy/bad-request')), 400)
      }
      if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        return json(failure(errorWithCode('请求格式无效', 'conversation-tidy/bad-request')), 400)
      }
      const op = typeof body.op === 'string' ? body.op : ''
      try {
        let value
        switch (op) {
          case 'list':
            value = await operations.list(body, request.signal)
            break
          case 'detail':
            value = await operations.detail(body.sessionId, request.signal)
            break
          case 'rename':
            value = await operations.rename(body.sessionId, body.title)
            break
          case 'refreshTitle':
            value = await operations.refreshTitle(body.sessionId, request.signal)
            break
          case 'archiveSession':
            value = await operations.archiveSession(
              body.sessionId,
              { stopActivity: body.stopActivity === true },
              request.signal,
            )
            break
          case 'unarchiveSession':
            value = await operations.unarchiveSession(body.sessionId, request.signal)
            break
          case 'deleteSession':
            value = await operations.deleteSession(body.sessionId, {
              deleteWorkspaceFiles: body.deleteWorkspaceFiles === true,
              confirmSharedWorkspace: body.confirmSharedWorkspace === true,
            }, request.signal)
            break
          case 'split':
            value = await operations.split(body, request.signal)
            break
          default:
            return json(failure(errorWithCode(`未知操作：${op}`, 'conversation-tidy/unknown-op')), 400)
        }
        return json({ ok: true, value })
      } catch (error) {
        return json(failure(error))
      }
    },
  }), 'conversation-tidy: api route')

  try {
    ctx.tools.register({
      name: 'tidy_conversations',
      description: [
        'Organize DSH conversations: audit or regenerate conversation titles and split a conversation into two when it contains unrelated topics.',
        'Actions:',
        '- list: list conversations with ids, titles and title flags (set includeArchived=true to include archived ones).',
        '- inspect: show the human prompts of a conversation with their 1-based promptIndex and atSeq, reply previews, suggested titles, and likely topic boundaries.',
        '- refresh_title: generate a fresh short title from all user messages, sized near the median of the other clean conversation titles (hard limit: 10 CJK characters or 6 words), and apply it. The new title is pinned.',
        '- rename: set an exact title.',
        '- split: split a conversation at a human-prompt boundary. The earlier part becomes a native fork; the later part becomes a new conversation with a handoff transcript. The original is archived by default. Without splitAtPrompt/atSeq, the strongest detected topic shift is used. Always call inspect first when choosing a boundary; the later part starts at prompt splitAtPrompt (1-based).',
        'If sessionId is omitted, the current conversation is used.',
      ].join('\n'),
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['list', 'inspect', 'refresh_title', 'rename', 'split'],
            description: 'One of: list, inspect, refresh_title, rename, split.',
          },
          sessionId: {
            type: 'string',
            description: 'Target conversation id. Defaults to the current conversation.',
          },
          title: {
            type: 'string',
            description: 'New title for action=rename.',
          },
          splitAtPrompt: {
            type: 'number',
            description: 'For action=split: 1-based ordinal of the user prompt where the second conversation starts (2 or later).',
          },
          atSeq: {
            type: 'number',
            description: 'For action=split: exact user-message seq of the split boundary, as shown by inspect.',
          },
          titleA: {
            type: 'string',
            description: 'For action=split: title of the earlier conversation.',
          },
          titleB: {
            type: 'string',
            description: 'For action=split: title of the later conversation.',
          },
          archiveSource: {
            type: 'boolean',
            description: 'For action=split: archive the original conversation after splitting. Defaults to true.',
          },
          includeArchived: {
            type: 'boolean',
            description: 'For action=list: include archived conversations.',
          },
        },
        required: ['action'],
        additionalProperties: false,
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: String(value) }],
      },
      async execute(args, exec) {
        const agent = exec?.agent
        if (agent === undefined) return '该工具只能在实时对话中使用。'
        try {
          const roots = ctx.agents.roots?.()
          if (Array.isArray(roots) && !roots.includes(agent)) {
            return '该工具只能在主对话（非子代理）中使用。'
          }
        } catch {
          // Older compositions may not expose roots(); the tool still works.
        }

        const action = typeof args?.action === 'string' ? args.action.trim() : ''
        const sessionId = typeof args?.sessionId === 'string' && args.sessionId.trim().length > 0
          ? args.sessionId.trim()
          : agent.session?.id
        try {
          switch (action) {
            case 'list': {
              const result = await operations.list({
                includeArchived: args?.includeArchived === true,
              })
              return formatList(result)
            }
            case 'inspect': {
              if (sessionId === undefined) return '无法确定要检查的对话。'
              const detail = await operations.detail(sessionId)
              return formatDetail(detail)
            }
            case 'refresh_title': {
              if (sessionId === undefined) return '无法确定要更新标题的对话。'
              const result = await operations.refreshTitle(sessionId)
              return `已更新标题为「${result.title}」。`
            }
            case 'rename': {
              if (sessionId === undefined) return '无法确定要改名的对话。'
              if (typeof args?.title !== 'string') return '请提供 title。'
              const result = await operations.rename(sessionId, args.title)
              return `已把对话标题改为「${result.title}」。`
            }
            case 'split': {
              if (sessionId === undefined) return '无法确定要拆分的对话。'
              const result = await operations.split({
                sessionId,
                atSeq: typeof args?.atSeq === 'number' ? args.atSeq : undefined,
                splitAtPrompt: typeof args?.splitAtPrompt === 'number' ? args.splitAtPrompt : undefined,
                titleA: typeof args?.titleA === 'string' ? args.titleA : undefined,
                titleB: typeof args?.titleB === 'string' ? args.titleB : undefined,
                archiveSource: args?.archiveSource === false ? false : true,
              })
              return formatSplit(result)
            }
            default:
              return '未知 action。可用：list、inspect、refresh_title、rename、split。'
          }
        } catch (error) {
          return `操作失败：${error?.message ?? String(error)}`
        }
      },
    })
  } catch (error) {
    console.warn(`[conversation-tidy] tool not registered: ${error?.message ?? String(error)}`)
  }
}
