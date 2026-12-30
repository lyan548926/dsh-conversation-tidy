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

const panelHooks = createHooks()
Object.assign(react, {
  useState: panelHooks.useState,
  useRef: panelHooks.useRef,
  useEffect: panelHooks.useEffect,
  useMemo: panelHooks.useMemo,
})
const panelFetchCalls = []
const panelFetch = (url, init) => new Promise((resolve, reject) => {
  panelFetchCalls.push({ url, init })
  pendingFetches.push({ resolve, reject })
})
const settle = () => new Promise(resolve => setImmediate(resolve))
const renderPanel = () => {
  panelHooks.begin()
  return main.component()
}
const allNodes = (node, out = []) => {
  if (Array.isArray(node)) {
    for (const child of node) allNodes(child, out)
    return out
  }
  if (!node || typeof node !== 'object') return out
  out.push(node)
  if (Array.isArray(node.children)) {
    for (const child of node.children) allNodes(child, out)
  }
  return out
}
const nodesByClass = (root, className) => allNodes(root).filter(node =>
  typeof node.props?.className === 'string' && node.props.className.split(/\s+/).includes(className))
const firstByClass = (root, className) => nodesByClass(root, className)[0]
const textOf = (node) => {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (node && Array.isArray(node.children)) return node.children.map(textOf).join('')
  return ''
}
const cardWith = (tree, title) => nodesByClass(tree, 'ct-card').find(card => textOf(card).includes(title))
const sideButtons = (tree, title) => {
  const card = cardWith(tree, title)
  assert.ok(card, `card exists: ${title}`)
  const side = firstByClass(card, 'ct-card-side')
  assert.ok(side, `card side exists: ${title}`)
  return side.children.filter(child => child && child.type === 'button')
}
const confirmButtons = (tree) => {
  const box = firstByClass(tree, 'ct-confirm')
  assert.ok(box, 'confirmation is visible')
  return nodesByClass(box, 'ct-confirm-actions')[0].children.filter(child => child && child.type === 'button')
}

const now = Date.now()
const initialItems = [
  { sessionId: 's1', title: '普通对话', titleSource: 'provider', flags: [], updatedAt: now, workspace: 'AI space', archived: false, running: false, agentAvailable: false },
  { sessionId: 's2', title: '正在运行的对话', titleSource: 'user', flags: [], updatedAt: now - 1000, workspace: 'AI space', archived: false, running: true, agentAvailable: true },
  { sessionId: 's3', title: '打开中的对话', titleSource: 'user', flags: [], updatedAt: now - 2000, workspace: 'AI space', archived: false, running: false, agentAvailable: true },
  { sessionId: 's4', title: '待删除的对话', titleSource: 'user', flags: [], updatedAt: now - 3000, workspace: 'AI space', archived: false, running: false, agentAvailable: false, cwd: 'C:\\work\\s4' },
  { sessionId: 's5', title: '连带文件的对话', titleSource: 'user', flags: [], updatedAt: now - 4000, workspace: 'AI space', archived: false, running: false, agentAvailable: false, cwd: 'C:\\work\\files' },
  { sessionId: 's6', title: '可拆分的对话', titleSource: 'user', flags: [], updatedAt: now - 5000, workspace: 'AI space', archived: false, running: false, agentAvailable: false, cwd: 'C:\\work\\split' },
]

try {
  globalThis.fetch = panelFetch
  globalThis.setTimeout = (fn, delay) => {
    const id = ++nextTimer
    timers.set(id, { fn, delay })
    return id
  }
  globalThis.clearTimeout = (id) => { timers.delete(id) }

  let panelTree = renderPanel()
  assert.equal(pendingFetches.length, 1, 'mounting the panel loads the list')
  assert.deepEqual(JSON.parse(panelFetchCalls[0].init.body), { op: 'list', includeArchived: false })
  respond({ ok: true, value: { items: initialItems, total: initialItems.length, providerActive: true } })
  await settle()
  assert.equal(pendingFetches.length, 1, 'the list load starts one batched recommendation request')
  assert.deepEqual(
    JSON.parse(panelFetchCalls.at(-1).init.body),
    { op: 'splitRecommendations', sessionIds: ['s1', 's2', 's3', 's4', 's5', 's6'] },
  )
  respond({
    ok: true,
    value: {
      items: [{
        sessionId: 's6',
        candidateCount: 2,
        recommended: { atSeq: 5, titleA: '量子计算科普', titleB: '本地网络代理' },
      }],
    },
  })
  await settle()
  panelTree = renderPanel()
  assert.equal(nodesByClass(panelTree, 'ct-card').length, 6)

  const recommendedRow = firstByClass(cardWith(panelTree, '可拆分的对话'), 'ct-recommend')
  assert.ok(recommendedRow, 'the recommended split is shown on the matching card')
  assert.ok(textOf(recommendedRow).includes('建议拆分'))
  assert.ok(textOf(recommendedRow).includes('量子计算科普'))
  assert.ok(textOf(recommendedRow).includes('本地网络代理'))
  assert.equal(
    nodesByClass(cardWith(panelTree, '普通对话'), 'ct-recommend').length,
    0,
    'cards without a recommendation do not show the badge',
  )

  let buttons = sideButtons(panelTree, '正在运行的对话')
  assert.equal(buttons.length, 2)
  assert.equal(textOf(buttons[0]), '归档')
  assert.equal(textOf(buttons[1]), '删除')

  const beforeBlocked = panelFetchCalls.length
  buttons[1].props.onClick()
  panelTree = renderPanel()
  assert.equal(panelFetchCalls.length, beforeBlocked, 'a running conversation is not sent to delete')
  assert.ok(textOf(firstByClass(panelTree, 'ct-notice')).includes('正在运行'))
  assert.equal(nodesByClass(panelTree, 'ct-confirm').length, 0)

  let pending = sideButtons(panelTree, '普通对话')[0].props.onClick()
  assert.deepEqual(JSON.parse(panelFetchCalls.at(-1).init.body), { op: 'archiveSession', sessionId: 's1' })
  panelTree = renderPanel()
  assert.equal(sideButtons(panelTree, '普通对话')[0].props.disabled, true)
  respond({ ok: true, value: { sessionId: 's1', archived: true } })
  await pending
  panelTree = renderPanel()
  assert.equal(cardWith(panelTree, '普通对话'), undefined)
  assert.ok(textOf(firstByClass(panelTree, 'ct-notice')).includes('已归档「普通对话」'))

  pending = sideButtons(panelTree, '正在运行的对话')[0].props.onClick()
  assert.deepEqual(JSON.parse(panelFetchCalls.at(-1).init.body), { op: 'archiveSession', sessionId: 's2' })
  respond({ ok: false, error: { code: 'conversation-tidy/active-session', message: '这个对话还有进行中的活动（running）。归档会先停止这些活动，是否继续？' } })
  await pending
  panelTree = renderPanel()
  assert.ok(cardWith(panelTree, '正在运行的对话'))
  assert.ok(textOf(firstByClass(panelTree, 'ct-confirm')).includes('归档有活动中的对话？'))
  assert.ok(textOf(firstByClass(panelTree, 'ct-confirm')).includes('是否继续？'))
  let confirm = confirmButtons(panelTree)
  assert.equal(textOf(confirm[0]), '停止并归档')
  pending = confirm[0].props.onClick()
  assert.deepEqual(JSON.parse(panelFetchCalls.at(-1).init.body), { op: 'archiveSession', sessionId: 's2', stopActivity: true })
  respond({ ok: true, value: { sessionId: 's2', archived: true, stoppedActivity: true } })
  await pending
  panelTree = renderPanel()
  assert.equal(cardWith(panelTree, '正在运行的对话'), undefined)
  assert.equal(nodesByClass(panelTree, 'ct-confirm').length, 0)

  const beforeLiveBlocked = panelFetchCalls.length
  sideButtons(panelTree, '打开中的对话')[1].props.onClick()
  panelTree = renderPanel()
  assert.equal(panelFetchCalls.length, beforeLiveBlocked, 'an open conversation is not sent to delete')
  assert.ok(textOf(firstByClass(panelTree, 'ct-notice')).includes('还打开着'))
  assert.equal(nodesByClass(panelTree, 'ct-confirm').length, 0)

  const beforeDeleteRequest = panelFetchCalls.length
  pending = sideButtons(panelTree, '待删除的对话')[1].props.onClick()
  panelTree = renderPanel()
  assert.equal(panelFetchCalls.length, beforeDeleteRequest + 1, 'delete is sent immediately without a confirmation dialog')
  assert.deepEqual(JSON.parse(panelFetchCalls.at(-1).init.body), { op: 'deleteSession', sessionId: 's4' })
  assert.equal(nodesByClass(panelTree, 'ct-confirm').length, 0)
  assert.equal(sideButtons(panelTree, '待删除的对话')[1].props.disabled, true)
  respond({
    ok: true,
    value: {
      sessionId: 's4', deleted: true, deletedSessionIds: ['s4'],
      workspacePath: 'C:\\work\\s4', workspaceDeleted: false, workspaceRetainedReason: 'shared',
    },
  })
  await pending
  panelTree = renderPanel()
  assert.equal(cardWith(panelTree, '待删除的对话'), undefined)
  assert.ok(textOf(firstByClass(panelTree, 'ct-notice')).includes('已永久删除对话「待删除的对话」'))
  assert.ok(textOf(firstByClass(panelTree, 'ct-notice')).includes('工作目录与其他对话或工作区共用，已保留'))
  assert.equal(nodesByClass(panelTree, 'ct-confirm').length, 0)

  pending = sideButtons(panelTree, '连带文件的对话')[1].props.onClick()
  panelTree = renderPanel()
  assert.deepEqual(JSON.parse(panelFetchCalls.at(-1).init.body), { op: 'deleteSession', sessionId: 's5' })
  assert.equal(nodesByClass(panelTree, 'ct-confirm').length, 0)
  respond({
    ok: true,
    value: {
      sessionId: 's5', deleted: true, deletedSessionIds: ['s5'],
      workspacePath: 'C:\\work\\files', workspaceDeleted: true,
    },
  })
  await pending
  panelTree = renderPanel()
  assert.equal(cardWith(panelTree, '连带文件的对话'), undefined)
  assert.ok(textOf(firstByClass(panelTree, 'ct-notice')).includes('已永久删除「连带文件的对话」的对话及工作目录中的全部文件'))
  assert.equal(nodesByClass(panelTree, 'ct-confirm').length, 0)

  const showArchived = nodesByClass(panelTree, 'ct-toggle').find(button => textOf(button) === '显示已归档')
  assert.ok(showArchived, 'show archived toggle is visible')
  showArchived.props.onClick()
  panelTree = renderPanel()
  assert.equal(pendingFetches.length, 1, 'enabling archived conversations reloads the list')
  assert.deepEqual(JSON.parse(panelFetchCalls.at(-1).init.body), { op: 'list', includeArchived: true })
  respond({
    ok: true,
    value: {
      items: [
        { ...initialItems[0], archived: true },
        { ...initialItems[1], archived: true, running: false },
        initialItems[2],
        initialItems[5],
      ],
      total: 4,
      providerActive: true,
    },
  })
  await settle()
  assert.equal(pendingFetches.length, 1, 'the reload also requests recommendations for the visible conversations')
  assert.deepEqual(
    JSON.parse(panelFetchCalls.at(-1).init.body),
    { op: 'splitRecommendations', sessionIds: ['s1', 's2', 's3', 's6'] },
  )
  respond({
    ok: true,
    value: {
      items: [{
        sessionId: 's6',
        candidateCount: 2,
        recommended: { atSeq: 5, titleA: '量子计算科普', titleB: '本地网络代理' },
      }],
    },
  })
  await settle()
  panelTree = renderPanel()
  assert.ok(cardWith(panelTree, '普通对话'))
  buttons = sideButtons(panelTree, '普通对话')
  assert.equal(textOf(buttons[0]), '取消归档')
  pending = buttons[0].props.onClick()
  assert.deepEqual(JSON.parse(panelFetchCalls.at(-1).init.body), { op: 'unarchiveSession', sessionId: 's1' })
  respond({ ok: true, value: { sessionId: 's1', archived: false } })
  await pending
  panelTree = renderPanel()
  assert.equal(textOf(sideButtons(panelTree, '普通对话')[0]), '归档')
  assert.ok(textOf(firstByClass(panelTree, 'ct-notice')).includes('已取消归档「普通对话」'))

  const splitCard = cardWith(panelTree, '可拆分的对话')
  assert.ok(splitCard)
  const recommendButton = nodesByClass(splitCard, 'ct-actions')[0].children
    .find(child => child && child.type === 'button' && textOf(child) === '推荐拆分')
  assert.ok(recommendButton, 'a recommended-split primary action is shown on the card')
  assert.ok(recommendButton.props.title.includes('量子计算科普'))
  assert.ok(recommendButton.props.title.includes('本地网络代理'))
  pending = recommendButton.props.onClick()
  assert.deepEqual(JSON.parse(panelFetchCalls.at(-1).init.body), { op: 'detail', sessionId: 's6' })
  respond({
    ok: true,
    value: {
      session: { sessionId: 's6', title: '可拆分的对话', archived: false, running: false },
      segments: [
        { index: 0, atSeq: 3, promptIndex: 1, promptText: '量子计算科普', replyText: '', toolCallCount: 0, suggestedTitle: '量子计算科普' },
        { index: 1, atSeq: 5, promptIndex: 2, promptText: '本地网络代理', replyText: '', toolCallCount: 0, suggestedTitle: '本地网络代理' },
      ],
      candidates: [
        { index: 0, atSeq: 3, titleA: '旧话题', titleB: '新话题', reason: 'topic' },
        { index: 1, atSeq: 5, titleA: '量子计算科普', titleB: '本地网络代理', reason: 'explicit' },
      ],
      recommended: { index: 0, atSeq: 3, titleA: '旧话题', titleB: '新话题', reason: 'topic' },
      splitDefaults: [{ titleA: '', titleB: '' }, { titleA: '量子计算科普', titleB: '本地网络代理' }],
    },
  })
  await pending
  panelTree = renderPanel()
  const titleInput = nodesByClass(panelTree, 'ct-input').find(input => input.props['aria-label'] === '前半部分标题')
  const laterTitleInput = nodesByClass(panelTree, 'ct-input').find(input => input.props['aria-label'] === '后半部分标题')
  assert.ok(titleInput && laterTitleInput)
  assert.equal(titleInput.props.value, '量子计算科普', 'the recommended boundary from the list is selected')
  assert.equal(laterTitleInput.props.value, '本地网络代理')
  assert.ok(textOf(panelTree).includes('seq 5'))
  console.log('ok - panel quick archive/delete buttons guard, delete permanently without confirmation and update the list')
  console.log('ok - panel cards show split recommendations and open the split view at the suggested boundary')
} finally {
  globalThis.fetch = realFetch
  globalThis.setTimeout = realSetTimeout
  globalThis.clearTimeout = realClearTimeout
}

console.log('client wiring tests passed')
