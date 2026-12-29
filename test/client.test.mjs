import assert from 'node:assert/strict'

let captured
globalThis.window = {
  __ModuleLoader__: {
    load(spec) { captured = spec },
  },
}

const react = {
  Fragment: Symbol('Fragment'),
  createElement(type, props, ...children) {
    if (typeof type === 'function') return type({ ...(props || {}), children })
    return { type, props: props || {}, children }
  },
  useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] },
  useEffect() {},
  useMemo(factory) { return factory() },
  useRef(value) { return { current: value } },
}
await import('../client.js')
assert.equal(captured.id, 'dsh-conversation-tidy')

const plugin = captured.factory(name => {
  if (name === 'react') return react
  throw new Error(`unexpected require: ${name}`)
})
assert.deepEqual(plugin.inject, ['locale', 'slots'])

const dictionaries = {}
const registrations = []
const commands = []
const selectedPanels = []
const openedSessions = []

const layout = {
  selectPanel(id) { selectedPanels.push(id) },
  panelInfo: { getSnapshot() { return { activePanelId: null } } },
}
const services = {
  uiWorkspace: { openSession(id) { openedSessions.push(id) } },
  layout,
  commandUi: {
    register(contribution) {
      commands.push(contribution)
      return () => {}
    },
  },
}

function makeEffect() {
  return (fn) => {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  }
}

const ctx = {
  locale: {
    register(namespace, dict) {
      dictionaries[namespace] = dict
      return () => {}
    },
    bind(namespace) {
      return key => dictionaries[namespace]?.zh?.[key] ?? dictionaries[namespace]?.en?.[key] ?? key
    },
  },
  slots: {
    inject(name, callback) {
      const dispose = callback()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    register(options, component) {
      registrations.push({ options, component })
      return () => {}
    },
  },
  effect: makeEffect(),
  inject(names, callback) {
    const scoped = { ...services, effect: makeEffect() }
    callback(scoped)
  },
}
plugin.apply(ctx)

const main = registrations.find(entry => entry.options.name === 'main')
const sidebar = registrations.find(entry => entry.options.name === 'sidebar.panellist')
assert.ok(main, 'main panel registered')
assert.equal(main.options.key, 'conversation-tidy')
assert.equal(typeof main.component, 'function')
assert.ok(sidebar, 'sidebar panel registered')
assert.equal(sidebar.options.id, 'conversation-tidy')
assert.equal(typeof sidebar.options.label, 'function')
assert.ok(sidebar.options.label().length > 0)
assert.notEqual(sidebar.options.label(), 'nav')
assert.equal(typeof sidebar.component, 'function')
const icon = sidebar.component({ size: 16 })
assert.ok(icon && icon.type === 'svg')

assert.equal(commands.length, 1)
const command = commands[0]
assert.equal(command.name, 'tidy')
assert.equal(command.available({}), true)
assert.equal(command.ui.kind, 'action')
command.ui.run({})
assert.deepEqual(selectedPanels, ['conversation-tidy'])

console.log('ok - client plugin registers the panel, sidebar entry and /tidy command')

const header = registrations.find(entry => entry.options.name === 'conversation.session.header.actions')
assert.ok(header, 'conversation header action registered')
assert.equal(header.options.id, 'conversation-tidy-title')
assert.equal(header.options.order, 20)
assert.equal(header.options.locale, sidebar.options.locale)
assert.equal(typeof header.component, 'function')

function createHooks() {
  let cells = []
  let cursor = 0
  return {
    useState(initial) {
      const index = cursor++
      if (!(index in cells)) cells[index] = { value: typeof initial === 'function' ? initial() : initial }
      const cell = cells[index]
      return [cell.value, (next) => { cell.value = typeof next === 'function' ? next(cell.value) : next }]
    },
    useRef(value) {
      const index = cursor++
      if (!(index in cells)) cells[index] = { current: value }
      return cells[index]
    },
    useEffect(fn, deps) {
      const index = cursor++
      const previous = cells[index]
      const changed = previous === undefined
        || deps === undefined
        || previous.deps === undefined
        || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))
      if (!changed) return
      if (previous && typeof previous.cleanup === 'function') previous.cleanup()
      const cleanup = fn()
      cells[index] = { deps, cleanup: typeof cleanup === 'function' ? cleanup : undefined }
    },
    useMemo(factory) { return factory() },
    begin() { cursor = 0 },
  }
}

const hooks = createHooks()
Object.assign(react, {
  useState: hooks.useState,
  useRef: hooks.useRef,
  useEffect: hooks.useEffect,
  useMemo: hooks.useMemo,
})

const realFetch = globalThis.fetch
const realSetTimeout = globalThis.setTimeout
const realClearTimeout = globalThis.clearTimeout
const fetchCalls = []
const pendingFetches = []
const timers = new Map()
let nextTimer = 0
globalThis.fetch = (url, init) => new Promise((resolve, reject) => {
  fetchCalls.push({ url, init })
  pendingFetches.push({ resolve, reject })
})
globalThis.setTimeout = (fn, delay) => {
  const id = ++nextTimer
  timers.set(id, { fn, delay })
  return id
}
globalThis.clearTimeout = (id) => { timers.delete(id) }

const renderHeader = (sessionId) => {
  hooks.begin()
  return header.component({ sessionId })
}
const buttonAndLive = (tree) => ({
  button: tree.children.find(child => child.type === 'button'),
  live: tree.children.find(child => child.type === 'span' && child.props.className === 'ct-header-live'),
  style: tree.children.find(child => child.type === 'style'),
})
const labelOf = button => button.children.find(child => child.type === 'span' && child.props.className === 'ct-header-label').children[0]
const respond = (body) => {
  const pending = pendingFetches.shift()
  pending.resolve({ ok: true, status: 200, json: async () => body })
}

try {
  let tree = renderHeader('s1')
  let { button, live, style } = buttonAndLive(tree)
  assert.ok(style.children[0].includes('.ct-header-action'))
  assert.equal(labelOf(button), '总结标题')
  assert.equal(button.props.type, 'button')
  assert.equal(button.props.disabled, false)
  assert.equal(button.props['aria-busy'], undefined)
  assert.equal(live.children[0], '')
  assert.equal(live.props.role, 'status')

  const click = button.props.onClick()
  assert.equal(fetchCalls.length, 1)
  assert.equal(fetchCalls[0].url, '/api/conversation-tidy')
  assert.equal(fetchCalls[0].init.method, 'POST')
  assert.equal(fetchCalls[0].init.credentials, 'same-origin')
  assert.deepEqual(JSON.parse(fetchCalls[0].init.body), { op: 'refreshTitle', sessionId: 's1' })

  tree = renderHeader('s1')
  ;({ button, live } = buttonAndLive(tree))
  assert.equal(labelOf(button), '总结中…')
  assert.equal(button.props.disabled, true)
  assert.equal(button.props['aria-busy'], 'true')
  assert.equal(live.children[0], '')
  await button.props.onClick()
  assert.equal(fetchCalls.length, 1, 'a second click while busy must not start another request')

  respond({ ok: true, value: { sessionId: 's1', title: '量子计算 中文标题' } })
  await click
  tree = renderHeader('s1')
  ;({ button, live } = buttonAndLive(tree))
  assert.equal(labelOf(button), '已更新')
  assert.ok(button.props.className.includes('ct-header-action-done'))
  assert.equal(button.props.disabled, false)
  assert.equal(button.props.title, '标题已更新为「量子计算 中文标题」')
  assert.equal(live.props.role, 'status')
  assert.equal(live.children[0], '标题已更新为「量子计算 中文标题」')
  assert.equal(timers.size, 1)
  assert.equal([...timers.values()][0].delay, 3200)

  for (const timer of [...timers.values()]) timer.fn()
  timers.clear()
  tree = renderHeader('s1')
  ;({ button, live } = buttonAndLive(tree))
  assert.equal(labelOf(button), '总结标题')
  assert.ok(!button.props.className.includes('ct-header-action-done'))
  assert.equal(live.children[0], '')

  const retryClick = button.props.onClick()
  respond({ ok: false, error: { message: '模型不可用' } })
  await retryClick
  tree = renderHeader('s1')
  ;({ button, live } = buttonAndLive(tree))
  assert.equal(labelOf(button), '重试')
  assert.ok(button.props.className.includes('ct-header-action-error'))
  assert.equal(button.props.disabled, false)
  assert.equal(live.props.role, 'alert')
  assert.equal(live.props['aria-live'], 'assertive')
  assert.equal(live.children[0], '总结标题失败：模型不可用。点击可重试。')
  assert.equal(button.props.title, live.children[0])

  const oldClick = button.props.onClick()
  assert.equal(fetchCalls.length, 3)
  renderHeader('s2')
  tree = renderHeader('s2')
  ;({ button, live } = buttonAndLive(tree))
  assert.equal(labelOf(button), '总结标题')
  assert.equal(button.props.disabled, false)
  respond({ ok: true, value: { sessionId: 's1', title: '旧会话标题' } })
  await oldClick
  tree = renderHeader('s2')
  ;({ button, live } = buttonAndLive(tree))
  assert.equal(labelOf(button), '总结标题')
  assert.equal(live.children[0], '')
  assert.equal(timers.size, 0, 'a stale response must not schedule the done timer')

  tree = renderHeader(undefined)
  button = buttonAndLive(tree).button
  assert.equal(button.props.disabled, true)
  await button.props.onClick()
  assert.equal(fetchCalls.length, 3)
  console.log('ok - header action renames the current session with busy, done, retry and stale-response guards')
} finally {
  globalThis.fetch = realFetch
  globalThis.setTimeout = realSetTimeout
  globalThis.clearTimeout = realClearTimeout
}

console.log('client wiring tests passed')
