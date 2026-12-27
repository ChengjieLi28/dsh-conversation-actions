/**
 * Conversation actions — browser half.
 *
 * Right-click a message in a Chat transcript to cut a new Session out of the
 * current one at that exact point of the durable Session log. The new Session is
 * created by the Session Controller's existing `session.fork` remote (an exact
 * inclusive event prefix) and is opened immediately afterwards.
 *
 * The clicked row is discovered from the mounted Chat DOM: every Conversation
 * content occurrence publishes `data-conversation-session`, and every Chat row
 * publishes its Conversation Context key as `data-chat-node-key` — the same
 * anchors the shipped Chat viewport, the fixed Escape route, and the
 * experimental Session Inspector read. Row identity is then resolved through
 * the public Chat snapshot (`nodes.get(key)`), which owns the durable sequence
 * and the enclosing Turn, so no DOM text is parsed.
 *
 * The Host row of this bundle is empty; no runtime module is required.
 */
window.__ModuleLoader__.load({
  id: 'dsh-conversation-actions',
  factory() {
    /** Locale namespace owned by this plugin. */
    const NS = 'conversationActions'

    /** Chinese copy; one of the two baseline locales the locale service requires. */
    const zh = {
      'menu.copySelection': '复制选中的文本',
      'menu.branchFromMessage': '从此消息分支（不含它的回答）',
      'menu.branchAfterTurn': '在此轮结束后分支（含整轮回答）',
      'menu.branchRunning': '本轮结束后才能分支',
      'menu.branchUnavailable': '此处暂不可分支',
      'menu.branchDenied': '没有创建分支的权限',
      'notice.forkFailed': '创建分支失败',
      'notice.forkMigration': '创建分支失败：源会话需要先完成格式升级，请打开该会话后重试',
      'notice.forkUnavailable': '创建分支失败：所选位置已不可用',
      'notice.forkDenied': '创建分支失败：没有权限',
      'notice.sourceGone': '创建分支失败：源会话已不可用',
      'notice.workspaceFailed': '分支已创建，但未能挂载到工作区；它可能稍后出现在侧栏中，请在那里查找',
      'notice.renameFailed': '分支已创建，但标题重命名失败',
      'notice.openFailed': '分支已创建，但无法打开',
      'notice.copySucceeded': '已复制选中的文本',
      'notice.copyFailed': '复制失败',
    }

    /** English copy; the locale service requires it beside `zh`. */
    const en = {
      'menu.copySelection': 'Copy selected text',
      'menu.branchFromMessage': 'Branch from this message (no reply)',
      'menu.branchAfterTurn': 'Branch after this turn (with reply)',
      'menu.branchRunning': 'Branch once this turn ends',
      'menu.branchUnavailable': 'Branching is unavailable here',
      'menu.branchDenied': 'No permission to branch here',
      'notice.forkFailed': 'Could not create the branch',
      'notice.forkMigration': 'Could not create the branch: the source Session needs a format upgrade. Open it once and retry.',
      'notice.forkUnavailable': 'Could not create the branch: that point of the history is no longer available',
      'notice.forkDenied': 'Could not create the branch: permission denied',
      'notice.sourceGone': 'Could not create the branch: the source Session is no longer available',
      'notice.workspaceFailed': 'The branch was created but could not be attached to its Workspace. It may appear in the sidebar shortly; look for it there.',
      'notice.renameFailed': 'The branch was created but its title could not be renamed',
      'notice.openFailed': 'The branch was created but could not be opened',
      'notice.copySucceeded': 'Copied selected text',
      'notice.copyFailed': 'Copy failed',
    }

    /** Right-click menu target family contributed by this plugin. */
    const TARGET_KIND = 'chatBranch'
    /** Conversation content attribute carrying the occurrence Session id. */
    const SESSION_ATTR = 'data-conversation-session'
    /** Chat row attribute carrying the Conversation Context key. */
    const ROW_ATTR = 'data-chat-node-key'
    /** Controls that keep their own native or feature-owned context menu. */
    const OWN_MENU_SELECTOR = 'a[href], button, input, textarea, select, [contenteditable="true"], [data-text-interaction-surface]'

    /**
     * Read a non-negative safe integer.
     * @param value - Untrusted candidate.
     * @returns The integer, or undefined for anything else.
     */
    function sequenceOf(value) {
      return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
    }

    /**
     * Read a non-empty string.
     * @param value - Untrusted candidate.
     * @returns The string, or undefined for anything else.
     */
    function stringOf(value) {
      return typeof value === 'string' && value !== '' ? value : undefined
    }

    /**
     * Resolve the Chat row and Conversation occurrence a gesture started in.
     * @param target - Event target.
     * @returns The Session id, the row, and its Context key, or undefined outside Chat rows.
     */
    function clickedRow(target) {
      if (target === null || typeof target !== 'object' || typeof target.closest !== 'function') return undefined
      const row = target.closest('[' + ROW_ATTR + ']')
      if (row === null || row === undefined) return undefined
      const flow = row.closest('[data-chat-flow]')
      if (flow === null || flow === undefined) return undefined
      const occurrence = row.closest('[' + SESSION_ATTR + ']')
      if (occurrence === null || occurrence === undefined) return undefined
      const sessionId = stringOf(occurrence.getAttribute(SESSION_ATTR))
      const rowKey = stringOf(row.getAttribute(ROW_ATTR))
      return sessionId === undefined || rowKey === undefined ? undefined : { sessionId, row, rowKey }
    }

    /**
     * Whether the gesture started on a control that owns its own context menu.
     * @param target - Event target.
     * @returns True when this plugin must not claim the gesture.
     */
    function ownsContextMenu(target) {
      return typeof target.closest === 'function' && target.closest(OWN_MENU_SELECTOR) != null
    }

    /**
     * Resolve the Chat node a clicked row currently represents.
     * @param ctx - Client plugin context.
     * @param sessionId - Session that owns the clicked transcript.
     * @param rowKey - Conversation Context key carried by the row.
     * @returns Session identity and the current Chat node, or undefined when unreadable.
     */
    function branchPlan(ctx, sessionId, rowKey) {
      const binding = ctx.sessions.binding(sessionId)
      if (binding === undefined || binding === null) return undefined
      const session = binding.session && typeof binding.session.getSnapshot === 'function'
        ? binding.session.getSnapshot()
        : undefined
      // A subagent conversation is a child of its creator; branching it into an
      // ordinary Session is not a supported continuation.
      if (session !== undefined && (session.removed === true || session.subagent)) return undefined
      const conversation = ctx.uiConversation.binding(binding)
      const snapshot = conversation && conversation.snapshot && typeof conversation.snapshot.getSnapshot === 'function'
        ? conversation.snapshot.getSnapshot()
        : undefined
      const chat = snapshot && snapshot.views && typeof snapshot.views.get === 'function'
        ? snapshot.views.get('chat')
        : undefined
      const node = chat && chat.nodes && typeof chat.nodes.get === 'function' ? chat.nodes.get(rowKey) : undefined
      if (node === undefined || node === null || node.visibility === 'hidden') return undefined
      return { sessionId, node }
    }

    /**
     * Read the Turn that owns a Chat node.
     * @param node - Chat node.
     * @returns The engine-owned Turn location, when the node belongs to one.
     */
    function turnOf(node) {
      const location = node.location
      if (location === null || location === undefined) return undefined
      return location.kind === 'turn' || location.kind === 'step' ? location.turn : undefined
    }

    /**
     * Durable sequence of a user message row.
     * @param node - Chat node.
     * @returns The message event seq for a turn-opening user row, otherwise undefined.
     */
    function messageCut(node) {
      // Only a turn-opening user message cuts cleanly: a steering message would
      // cut inside an open turn. Renderer anchors can be fractional, so the
      // durable payload seq is the only safe boundary here.
      if (node.kind !== 'user') return undefined
      return node.data === null || node.data === undefined ? undefined : sequenceOf(node.data.seq)
    }

    /**
     * Durable sequence of the enclosing completed Turn.
     * @param node - Chat node.
     * @returns The turn/end seq, or undefined while the Turn has no recorded end.
     */
    function turnCut(node) {
      const turn = turnOf(node)
      if (turn === undefined || turn.end === null || turn.end === undefined) return undefined
      return sequenceOf(turn.end.seq)
    }

    /**
     * Whether the current Peer may fork this Session.
     * @param ctx - Client plugin context.
     * @param sessionId - Source Session.
     * @returns The current access answer.
     */
    function mayFork(ctx, sessionId) {
      const access = ctx.remoteAccess
      if (access === undefined || access === null || typeof access.source !== 'function') return true
      const source = access.source('session', sessionId, 'session/fork')
      return typeof source?.getSnapshot === 'function' ? source.getSnapshot() !== false : true
    }

    /**
     * Read the Remote failure code from a thrown fork error.
     * @param error - Rejection from the fork remote.
     * @returns Remote failure code, or undefined for an unstructured error.
     */
    function errorCode(error) {
      const rpc = error !== null && typeof error === 'object' ? error.rpcError : undefined
      return (rpc !== null && typeof rpc === 'object' ? stringOf(rpc.code) : undefined)
        ?? (error !== null && typeof error === 'object' ? stringOf(error.code) : undefined)
    }

    /**
     * Describe a fork failure in the active locale.
     * @param t - Locale translator.
     * @param error - Rejection from the fork remote.
     * @returns Localized failure copy.
     */
    function forkFailureText(t, error) {
      const code = errorCode(error)
      if (code === 'session/migration-required') return t('notice.forkMigration')
      if (code === 'session/fork-unavailable') return t('notice.forkUnavailable')
      if (code === 'session/not-found') return t('notice.sourceGone')
      if (code === 'session/workspace-attach-failed') return t('notice.workspaceFailed')
      if (code === 'gateway/forbidden' || code === 'gateway/unauthorized' || code === 'remote-access/denied') {
        return t('notice.forkDenied')
      }
      return t('notice.forkFailed')
    }

    /**
     * Copy text through the browser clipboard, reporting failure without throwing.
     * @param ctx - Client plugin context.
     * @param t - Locale translator.
     * @param text - Selected text captured at gesture time.
     * @returns Completion of the copy.
     */
    function copySelection(ctx, t, text) {
      const clipboard = typeof navigator === 'undefined' || navigator === null ? undefined : navigator.clipboard
      if (clipboard === undefined || clipboard === null || typeof clipboard.writeText !== 'function') {
        ctx.contextMenus.notify(t('notice.copyFailed'), false)
        return Promise.resolve()
      }
      return Promise.resolve()
        .then(() => clipboard.writeText(text))
        .then(() => { ctx.contextMenus.notify(t('notice.copySucceeded'), true) })
        .catch(() => { ctx.contextMenus.notify(t('notice.copyFailed'), false) })
    }

    /**
     * Open one created child Session, reporting a navigation failure without throwing.
     * @param ctx - Client plugin context.
     * @param t - Locale translator.
     * @param childId - Created Session identity.
     */
    function openChild(ctx, t, childId) {
      try {
        ctx.uiWorkspace.openSession(childId)
      } catch {
        ctx.contextMenus.notify(t('notice.openFailed'), false)
      }
    }

    /**
     * Fork one exact inclusive prefix and open the resulting Session.
     * @param ctx - Client plugin context.
     * @param t - Locale translator.
     * @param sessionId - Source Session.
     * @param atSeq - Exact inclusive source event sequence.
     * @returns Completion of the fork and navigation.
     */
    function forkAt(ctx, t, sessionId, atSeq) {
      let childId
      return Promise.resolve()
        .then(() => ctx.sessions.fork({
          sessionId,
          atSeq,
          increaseTitle: true,
          onCreated: (created) => { childId = created },
        }))
        .then((returned) => {
          childId = childId ?? returned
          openChild(ctx, t, childId)
        })
        .catch((error) => {
          // `increaseTitle` renames after the child exists; a rename failure
          // still leaves a usable branch, so navigate to the created child.
          // DSH also calls `onCreated` before rejecting with
          // `session/workspace-attach-failed`; report that specific notice.
          if (childId !== undefined) {
            const rename = typeof error?.message === 'string'
              && error.message.startsWith('fork child rename failed')
            const notice = rename
              ? 'notice.renameFailed'
              : errorCode(error) === 'session/workspace-attach-failed'
                ? 'notice.workspaceFailed'
                : 'notice.forkFailed'
            ctx.contextMenus.notify(t(notice), false)
            openChild(ctx, t, childId)
            return
          }
          ctx.contextMenus.notify(forkFailureText(t, error), false)
        })
    }

    /**
     * Build the branch actions offered for the captured target.
     * @param ctx - Client plugin context.
     * @param t - Locale translator.
     * @param value - Captured menu target value.
     * @returns Ordered menu actions; a single disabled row when nothing can be cut.
     */
    function branchActions(ctx, t, value) {
      const plan = branchPlan(ctx, value.sessionId, value.rowKey)
      if (plan === undefined) {
        return [{ id: 'unavailable', label: t('menu.branchUnavailable'), disabled: true }]
      }
      if (!mayFork(ctx, value.sessionId)) {
        return [{ id: 'denied', label: t('menu.branchDenied'), disabled: true }]
      }
      const message = messageCut(plan.node)
      const turn = turnCut(plan.node)
      const actions = []
      if (message !== undefined) {
        actions.push({
          id: 'from-message',
          label: t('menu.branchFromMessage'),
          run: () => forkAt(ctx, t, value.sessionId, message),
        })
      }
      if (turn !== undefined) {
        actions.push({
          id: 'after-turn',
          label: t('menu.branchAfterTurn'),
          run: () => forkAt(ctx, t, value.sessionId, turn),
        })
      }
      if (actions.length === 0) {
        const openTurn = turnOf(plan.node) !== undefined
        actions.push({ id: 'unavailable', label: t(openTurn ? 'menu.branchRunning' : 'menu.branchUnavailable'), disabled: true })
      }
      return actions
    }

    /**
     * Register the right-click gesture, its menu contribution, and copy.
     * @param ctx - Client plugin context.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'conversation-actions: dictionaries')
      const t = ctx.locale.bind(NS)

      ctx.effect(() => ctx.contextMenus.register({
        id: 'conversation-actions',
        target: TARGET_KIND,
        order: 100,
        resolve(value, signal) {
          if (signal !== undefined && signal.aborted === true) return []
          const actions = []
          const selection = typeof value.selection === 'string' ? value.selection : ''
          if (selection !== '') {
            actions.push({
              id: 'copy',
              label: t('menu.copySelection'),
              run: () => copySelection(ctx, t, selection),
            })
          }
          const branches = branchActions(ctx, t, value)
          for (const [index, action] of branches.entries()) {
            if (index === 0 && actions.length > 0) action.separatorBefore = true
            actions.push(action)
          }
          return actions
        },
      }), 'conversation-actions: context menu')

      /**
       * Claim a right-click inside a Chat transcript.
       * @param event - Browser contextmenu event.
       */
      const onContextMenu = (event) => {
        if (event.defaultPrevented === true) return
        const target = event.target
        if (target === null || target === undefined) return
        const clicked = clickedRow(target)
        if (clicked === undefined || ownsContextMenu(target)) return
        if (branchPlan(ctx, clicked.sessionId, clicked.rowKey) === undefined) return
        const selection = typeof document.getSelection === 'function'
          ? document.getSelection()?.toString() ?? ''
          : ''
        const keyboard = event.clientX === 0 && event.clientY === 0
        const bounds = keyboard && typeof clicked.row.getBoundingClientRect === 'function'
          ? clicked.row.getBoundingClientRect()
          : undefined
        event.preventDefault()
        ctx.contextMenus.open({
          kind: TARGET_KIND,
          value: {
            sessionId: clicked.sessionId,
            rowKey: clicked.rowKey,
            selection,
          },
        }, keyboard && bounds !== undefined
          ? { x: bounds.left + Math.min(bounds.width / 2, 160), y: bounds.top + bounds.height }
          : { x: event.clientX, y: event.clientY })
      }

      ctx.effect(() => {
        document.addEventListener('contextmenu', onContextMenu)
        return () => { document.removeEventListener('contextmenu', onContextMenu) }
      }, 'conversation-actions: transcript gesture')
    }

    return {
      inject: ['contextMenus', 'locale', 'remoteAccess', 'sessions', 'uiConversation', 'uiWorkspace'],
      apply,
    }
  },
})
