/**
 * Node test for the browser half of the conversation-actions bundle.
 *
 * The client artifact is a classic script that registers a factory through
 * `window.__ModuleLoader__`; this harness loads it in the same realm with a
 * minimal fake DOM and a fake Client context, then exercises the right-click
 * gesture, the context-menu resolution, fork calls, navigation, and failure
 * feedback.
 *
 * Run: node test/plugin.test.cjs   (or ELECTRON_RUN_AS_NODE=1 <electron> test/plugin.test.cjs)
 */
'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '..')
const CLIENT_SOURCE = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')

// ── fake DOM ────────────────────────────────────────────────────────────────

function parseSelector(selector) {
  return selector.split(',').map((part) => {
    const text = part.trim()
    const tag = /^[a-z][a-z0-9-]*/i.exec(text)?.[0]?.toLowerCase()
    const predicates = []
    for (const match of text.matchAll(/\[([a-z0-9-]+)(?:="([^"]*)")?\]/gi)) {
      predicates.push({ name: match[1].toLowerCase(), value: match[2] })
    }
    return { tag, predicates }
  })
}

function matchesSimple(element, simple) {
  if (simple.tag !== undefined && element.tagName.toLowerCase() !== simple.tag) return false
  return simple.predicates.every(({ name, value }) => {
    const actual = element.getAttribute(name)
    if (actual === null) return false
    return value === undefined ? true : actual === value
  })
}

class FakeElement {
  constructor(attributes = {}, tagName = 'div') {
    this.attrs = { ...attributes }
    this.tagName = tagName.toUpperCase()
    this.parent = null
    this.children = []
  }

  append(child) {
    child.parent = this
    this.children.push(child)
    return child
  }

  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null
  }

  closest(selector) {
    const parts = parseSelector(selector)
    for (let node = this; node !== null && node !== undefined; node = node.parent) {
      if (parts.some(part => matchesSimple(node, part))) return node
    }
    return null
  }

  getBoundingClientRect() {
    return { left: 120, top: 260, width: 320, height: 44, right: 440, bottom: 304 }
  }
}

class FakeDocument {
  constructor() {
    this.listeners = new Map()
    this.selectionText = ''
  }

  addEventListener(type, listener) {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }

  removeEventListener(type, listener) {
    const list = this.listeners.get(type) ?? []
    this.listeners.set(type, list.filter(candidate => candidate !== listener))
  }

  getSelection() {
    const text = this.selectionText
    return { toString: () => text }
  }

  dispatch(type, event) {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener(event)
    return event
  }
}

// ── fixtures ────────────────────────────────────────────────────────────────

function makeMenuEvent(target, { x = 200, y = 120, defaultPrevented = false } = {}) {
  return {
    target,
    clientX: x,
    clientY: y,
    defaultPrevented,
    preventDefaultCallCount: 0,
    preventDefault() {
      this.preventDefaultCallCount += 1
      this.defaultPrevented = true
    },
  }
}

/** A Chat node with the Session shape the plugin reads. */
function chatNode(kind, { seq, turn = 2, turnEnd = 60, visibility = 'visible' } = {}) {
  return {
    kind,
    anchorSeq: seq,
    visibility,
    data: { kind, seq, turn },
    location: {
      kind: 'step',
      turn: { turn, end: turnEnd === null || turnEnd === undefined ? undefined : { seq: turnEnd } },
      step: { step: 1 },
    },
  }
}

/** Build the fake Client context plus recording doubles. */
function createHarness({ nodes = {}, sessionId = 'sess-1', bindingAvailable = true } = {}) {
  const document = new FakeDocument()
  const recorded = {
    opened: [],
    notified: [],
    forks: [],
    openedSessions: [],
    registered: [],
    dictionaries: undefined,
    namespace: undefined,
    locales: [],
    forkImpl: null,
    openImpl: null,
    bindingAvailable,
    accessAllowed: true,
    disposers: [],
  }
  const chat = { nodes: { get: (key) => nodes[key] } }
  const binding = {
    session: { getSnapshot: () => ({ removed: false, subagent: null }) },
    conversation: {
      snapshot: { getSnapshot: () => ({ views: new Map([['chat', chat]]) }) },
    },
  }
  const bindings = new Map([[sessionId, binding]])

  const translate = (key) => {
    const dictionary = recorded.dictionaries?.[recorded.activeLocale ?? 'zh'] ?? {}
    return dictionary[key] ?? key
  }

  const ctx = {
    effect(factory) {
      const disposer = factory()
      if (typeof disposer === 'function') recorded.disposers.push(disposer)
      return typeof disposer === 'function' ? disposer : () => {}
    },
    locale: {
      register(namespace, dictionaries) {
        recorded.namespace = namespace
        recorded.dictionaries = dictionaries
        recorded.locales = Object.keys(dictionaries)
        return () => {}
      },
      bind(namespace) {
        assert.equal(namespace, recorded.namespace)
        return translate
      },
    },
    contextMenus: {
      register(contribution) {
        recorded.registered.push(contribution)
        return () => {}
      },
      open(target, point) {
        recorded.opened.push({ target, point })
      },
      notify(text, success) {
        recorded.notified.push({ text, success })
      },
    },
    remoteAccess: {
      source(kind, id, action) {
        recorded.accessQuery = { kind, id, action }
        return { getSnapshot: () => recorded.accessAllowed }
      },
    },
    sessions: {
      binding(id) {
        return recorded.bindingAvailable ? bindings.get(id) : undefined
      },
      fork(options) {
        recorded.forks.push(options)
        return recorded.forkImpl === null
          ? Promise.resolve('child-session')
          : recorded.forkImpl(options)
      },
    },
    uiConversation: {
      binding(owner) {
        assert.equal(owner, binding)
        return owner.conversation
      },
    },
    uiWorkspace: {
      openSession(id) {
        if (recorded.openImpl !== null) return recorded.openImpl(id)
        recorded.openedSessions.push(id)
      },
    },
  }

  const clipboardWrites = []
  const fakeWindow = {
    __ModuleLoader__: {
      load(entry) {
        recorded.entry = entry
      },
    },
  }
  const fakeNavigator = {
    clipboard: {
      writeText: async (text) => { clipboardWrites.push(text) },
    },
  }
  // Same realm as the test: a `new Function` parameter keeps every produced
  // object on the test's prototypes, unlike a separate vm realm.
  const boot = new Function('window', 'document', 'navigator', 'console', CLIENT_SOURCE)
  boot(fakeWindow, document, fakeNavigator, console)

  return {
    ctx,
    document,
    recorded,
    chat,
    clipboardWrites,
    loadPlugin() {
      assert.ok(recorded.entry, 'client script must register a module entry')
      const plugin = recorded.entry.factory()
      plugin.apply(ctx)
      return plugin
    },
    contribution() {
      const contribution = recorded.registered.find(candidate => candidate.target === 'chatBranch')
      assert.ok(contribution, 'branch target contribution must be registered')
      return contribution
    },
    setNodes(next) {
      for (const key of Object.keys(nodes)) delete nodes[key]
      Object.assign(nodes, next)
    },
  }
}

/**
 * Build `occurrence[data-conversation-session] > [data-chat-flow] > row[data-chat-node-key] > leaf`.
 * @param document - Fake document.
 * @param rowKey - Conversation Context key on the row.
 * @param options - `kind`, `occurrence`, and extra leaf attributes.
 * @returns The built element tree.
 */
function buildRowTree(document, rowKey, { leafTag = 'div', leafAttrs = {} } = {}) {
  const occurrence = new FakeElement({ 'data-conversation-session': 'sess-1', 'data-conversation-region': 'chat' })
  const flow = occurrence.append(new FakeElement({ 'data-chat-flow': '' }))
  const row = flow.append(new FakeElement({ 'data-chat-node-key': rowKey }))
  const leaf = row.append(new FakeElement({ 'data-text-interaction-source': '', ...leafAttrs }, leafTag))
  return { occurrence, flow, row, leaf }
}

/** Read the single opened menu or fail. */
function openedTarget(harness) {
  assert.equal(harness.recorded.opened.length, 1, 'exactly one menu should open')
  return harness.recorded.opened[0].target
}

// ── tests ───────────────────────────────────────────────────────────────────

test('registers the module id, services, locales, and menu contribution', () => {
  const harness = createHarness()
  const plugin = harness.loadPlugin()
  assert.deepEqual(harness.recorded.entry.id, 'dsh-conversation-actions')
  assert.deepEqual(plugin.inject, ['contextMenus', 'locale', 'remoteAccess', 'sessions', 'uiConversation', 'uiWorkspace'])
  assert.equal(harness.recorded.namespace, 'conversationActions')
  assert.deepEqual(harness.recorded.locales.sort(), ['en', 'zh'])
  assert.deepEqual(
    Object.keys(harness.recorded.dictionaries.zh).sort(),
    Object.keys(harness.recorded.dictionaries.en).sort(),
  )
  const contribution = harness.contribution()
  assert.equal(contribution.id, 'conversation-actions')
  assert.equal(contribution.order, 100)
  assert.equal(typeof contribution.resolve, 'function')
})

test('right-click on a user message offers message and turn-end branches', () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42, turnEnd: 60 }) })
  const { leaf } = buildRowTree(harness.document, '9:input-message-a1')

  const event = harness.document.dispatch('contextmenu', makeMenuEvent(leaf))
  assert.equal(event.preventDefaultCallCount, 1)
  const { target, point } = harness.recorded.opened[0]
  assert.equal(target.kind, 'chatBranch')
  assert.deepEqual(target.value, { sessionId: 'sess-1', rowKey: '9:input-message-a1', selection: '' })
  assert.deepEqual(point, { x: 200, y: 120 })

  const actions = harness.contribution().resolve(target.value, new AbortController().signal)
  assert.deepEqual(actions.map(action => action.id), ['from-message', 'after-turn'])
  assert.equal(actions[0].label, '从此消息分支（不含它的回答）')
  assert.equal(actions[1].label, '在此轮结束后分支（含整轮回答）')
})

test('running the message branch forks at the durable message seq and opens the child', async () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42, turnEnd: 60 }) })
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '9:input-message-a1', selection: '' },
    new AbortController().signal,
  )
  await actions[0].run()
  assert.equal(harness.recorded.forks.length, 1)
  assert.equal(harness.recorded.forks[0].sessionId, 'sess-1')
  assert.equal(harness.recorded.forks[0].atSeq, 42)
  assert.equal(harness.recorded.forks[0].increaseTitle, true)
  assert.equal(typeof harness.recorded.forks[0].onCreated, 'function')
  assert.deepEqual(harness.recorded.openedSessions, ['child-session'])
  assert.deepEqual(harness.recorded.notified, [])
})

test('running the turn-end branch forks at the enclosing turn end', async () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '13:assistant-stepb2': chatNode('assistant-step', { seq: 50, turnEnd: 60 }) })
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '13:assistant-stepb2', selection: '' },
    new AbortController().signal,
  )
  assert.deepEqual(actions.map(action => action.id), ['after-turn'])
  await actions[0].run()
  assert.equal(harness.recorded.forks[0].atSeq, 60)
  assert.deepEqual(harness.recorded.openedSessions, ['child-session'])
})

test('a steering message keeps only the turn-end cut', () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '8:steeringa3': chatNode('steering', { seq: 45, turnEnd: 60 }) })
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '8:steeringa3', selection: '' },
    new AbortController().signal,
  )
  assert.deepEqual(actions.map(action => action.id), ['after-turn'])
})

test('a running turn reports the unavailable action instead of forking', () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '13:assistant-stepc3': chatNode('assistant-step', { seq: 70, turnEnd: null }) })
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '13:assistant-stepc3', selection: '' },
    new AbortController().signal,
  )
  assert.equal(actions.length, 1)
  assert.equal(actions[0].id, 'unavailable')
  assert.equal(actions[0].disabled, true)
  assert.equal(actions[0].label, '本轮结束后才能分支')
  assert.equal(actions[0].run, undefined)
})

test('denied fork permission reports a disabled action', () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.recorded.accessAllowed = false
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '9:input-message-a1', selection: '' },
    new AbortController().signal,
  )
  assert.deepEqual(harness.recorded.accessQuery, { kind: 'session', id: 'sess-1', action: 'session/fork' })
  assert.equal(actions.length, 1)
  assert.equal(actions[0].id, 'denied')
  assert.equal(actions[0].disabled, true)
  assert.equal(actions[0].label, '没有创建分支的权限')
})

test('a selected text adds a copy action before the branch group', async () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '9:input-message-a1', selection: 'copied text' },
    new AbortController().signal,
  )
  assert.deepEqual(actions.map(action => action.id), ['copy', 'from-message', 'after-turn'])
  assert.equal(actions[0].separatorBefore, undefined)
  assert.equal(actions[1].separatorBefore, true)
  assert.equal(actions[2].separatorBefore, undefined)
  await actions[0].run()
  assert.deepEqual(harness.clipboardWrites, ['copied text'])
  assert.deepEqual(harness.recorded.notified, [{ text: '已复制选中的文本', success: true }])
})

test('gesture captures the current text selection into the captured target', () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.document.selectionText = 'selected words'
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  const { leaf } = buildRowTree(harness.document, '9:input-message-a1')
  harness.document.dispatch('contextmenu', makeMenuEvent(leaf))
  assert.equal(openedTarget(harness).value.selection, 'selected words')
})

test('ignores gestures outside Chat rows and on controls that own their menu', () => {
  const cases = [
    { name: 'composer', build: () => new FakeElement({ 'data-composer-seat': '' }) },
    { name: 'no occurrence', build: (harness) => {
      const flow = new FakeElement({ 'data-chat-flow': '' })
      const row = flow.append(new FakeElement({ 'data-chat-node-key': '9:input-message-a1' }))
      return row.append(new FakeElement({ 'data-text-interaction-source': '' }))
    } },
    { name: 'group header', build: () => {
      const occurrence = new FakeElement({ 'data-conversation-session': 'sess-1' })
      const flow = occurrence.append(new FakeElement({ 'data-chat-flow': '' }))
      return flow.append(new FakeElement({ 'data-chat-group-key': 'g1' }))
    } },
    { name: 'button', build: (harness) => buildRowTree(harness.document, '9:input-message-a1', { leafTag: 'button' }).leaf },
    { name: 'anchor', build: (harness) => buildRowTree(harness.document, '9:input-message-a1', { leafTag: 'a', leafAttrs: { href: '#' } }).leaf },
  ]
  for (const entry of cases) {
    const harness = createHarness()
    harness.loadPlugin()
    harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
    const event = harness.document.dispatch('contextmenu', makeMenuEvent(entry.build(harness)))
    assert.equal(harness.recorded.opened.length, 0, `opened for ${entry.name}`)
    assert.equal(event.preventDefaultCallCount, 0, `prevented for ${entry.name}`)
  }
})

test('ignores an already-handled gesture, unknown rows, and hidden rows', () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ 'hidden-row': chatNode('user', { seq: 42, visibility: 'hidden' }) })
  const { leaf } = buildRowTree(harness.document, '9:input-message-a1')
  const prevented = harness.document.dispatch('contextmenu', makeMenuEvent(leaf, { defaultPrevented: true }))
  assert.equal(prevented.preventDefaultCallCount, 0)
  const unknown = harness.document.dispatch('contextmenu', makeMenuEvent(leaf))
  assert.equal(unknown.preventDefaultCallCount, 0)
  const hiddenLeaf = buildRowTree(harness.document, 'hidden-row').leaf
  const hidden = harness.document.dispatch('contextmenu', makeMenuEvent(hiddenLeaf))
  assert.equal(hidden.preventDefaultCallCount, 0)
  assert.equal(harness.recorded.opened.length, 0)
})

test('keyboard-triggered context menu is placed against the clicked row', () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  const { leaf } = buildRowTree(harness.document, '9:input-message-a1')
  harness.document.dispatch('contextmenu', makeMenuEvent(leaf, { x: 0, y: 0 }))
  assert.deepEqual(harness.recorded.opened[0].point, { x: 280, y: 304 })
})

test('fork failure is reported with localized feedback', async () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  harness.recorded.forkImpl = () => Promise.reject(Object.assign(new Error('nope'), {
    rpcError: { code: 'session/migration-required', message: 'open the source first' },
  }))
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '9:input-message-a1', selection: '' },
    new AbortController().signal,
  )
  await actions[0].run()
  assert.deepEqual(harness.recorded.notified, [
    { text: '创建分支失败：源会话需要先完成格式升级，请打开该会话后重试', success: false },
  ])
  assert.deepEqual(harness.recorded.openedSessions, [])
})

test('a post-create rename failure still opens the created child', async () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  harness.recorded.forkImpl = (options) => {
    options.onCreated('child-created')
    return Promise.reject(new Error('fork child rename failed: gateway/internal: boom'))
  }
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '9:input-message-a1', selection: '' },
    new AbortController().signal,
  )
  await actions[0].run()
  assert.deepEqual(harness.recorded.openedSessions, ['child-created'])
  assert.deepEqual(harness.recorded.notified, [{ text: '分支已创建，但标题重命名失败', success: false }])
})

test('a workspace attach failure after creation reports the workspace notice and opens the child', async () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  harness.recorded.forkImpl = (options) => {
    options.onCreated('child-published')
    return Promise.reject(Object.assign(
      new Error('session fork failed: session/workspace-attach-failed: workspace refused'),
      { rpcError: { code: 'session/workspace-attach-failed', message: 'workspace refused' } },
    ))
  }
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '9:input-message-a1', selection: '' },
    new AbortController().signal,
  )
  await actions[0].run()
  assert.deepEqual(harness.recorded.openedSessions, ['child-published'])
  assert.deepEqual(harness.recorded.notified, [{
    text: '分支已创建，但未能挂载到工作区；它可能稍后出现在侧栏中，请在那里查找',
    success: false,
  }])
})

test('a navigation failure after the fork is reported as such', async () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  harness.recorded.openImpl = () => { throw new Error('navigation refused') }
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '9:input-message-a1', selection: '' },
    new AbortController().signal,
  )
  await actions[0].run()
  assert.deepEqual(harness.recorded.notified, [{ text: '分支已创建，但无法打开', success: false }])
})

test('a missing source Session is reported instead of navigated', async () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  harness.recorded.forkImpl = () => Promise.reject(Object.assign(new Error('missing'), {
    rpcError: { code: 'session/not-found', message: 'gone' },
  }))
  const actions = harness.contribution().resolve(
    { sessionId: 'sess-1', rowKey: '9:input-message-a1', selection: '' },
    new AbortController().signal,
  )
  await actions[0].run()
  assert.deepEqual(harness.recorded.notified, [{ text: '创建分支失败：源会话已不可用', success: false }])
  assert.deepEqual(harness.recorded.openedSessions, [])
})

test('disposing the plugin removes the document listener and menu contribution', () => {
  const harness = createHarness()
  harness.loadPlugin()
  harness.setNodes({ '9:input-message-a1': chatNode('user', { seq: 42 }) })
  const { leaf } = buildRowTree(harness.document, '9:input-message-a1')
  for (const disposer of harness.recorded.disposers) disposer()
  harness.document.dispatch('contextmenu', makeMenuEvent(leaf))
  assert.equal(harness.recorded.opened.length, 0)
})
