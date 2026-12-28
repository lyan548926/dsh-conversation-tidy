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
console.log('client wiring tests passed')
