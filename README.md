# Conversation actions

[中文](README.zh.md)

[![CI](https://github.com/ChengjieLi28/dsh-conversation-actions/actions/workflows/ci.yml/badge.svg)](https://github.com/ChengjieLi28/dsh-conversation-actions/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ChengjieLi28/dsh-conversation-actions)](https://github.com/ChengjieLi28/dsh-conversation-actions/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Message-level actions for a DeepSeek Harness conversation. Right-click a message to branch a new Session from that exact point and continue there — the Codex-style "create chat branch", built as a DSH client plugin. The source Session is left untouched.

This is a message-level plugin: it operates on the conversation's own messages through a right-click context menu. It does not manage a session tree or rewrite the sidebar; each branch is an ordinary independent DSH Session.

![Right-click a message to branch a new Session from that point](docs/preview.svg)

## Features

- **Branch from this message (no reply)** — right-click one of your own user messages. The new Session keeps the history through that message (the message itself is included, its assistant reply is not), then you continue with a new message there.
- **Branch after this turn (with reply)** — right-click any row of a completed turn (assistant reply, tool card, turn footer). The new Session keeps the whole turn, including the assistant's answer. It keeps the same durable prefix and incremented title as DSH's built-in **Branch into a new conversation** button at the end of a completed turn; this plugin opens the new Session directly instead of moving it above the source in the sidebar.
- The branch is an independent ordinary Session: it inherits the exact durable event prefix (history), the working directory, the Workspace, and the agent preset, and its title is incremented (`Title (1)`, `Title (2)`, …). It opens immediately; the source Session keeps running or stays ready as before.
- Text actions: right-click with a text selection also offers **Copy selected text** with success/failure feedback.
- Safe by default: only completed turns offer the turn-end cut; subagent conversations are not branchable; the menu follows the current user's fork permission; controls that own their own context menu (links, buttons, inputs, images) keep it.

## Requirements

- DeepSeek Harness Desktop or Web with the standard composition (Chat, context menu, Session Controller, Workspace). Requires DSH `0.4.0-rc.1` or newer in the 0.4 line (`engines.dsh: ^0.4.0-rc.1`); checked against DSH `0.4.0-rc.1` with its bundle validator, unit tests, and a 0.4 source/upgrade-guide audit. DSH 0.3.x users can install the 0.3.0 release; DSH 0.2.x users can install the 0.2.1 release.
- No build step, no runtime dependencies: the browser half is a plain classic script and the Host half is an empty `apply()`.

## Install

The bundle installs through a plugin index in Discover, from this Git repository, from a release tarball, or from a local directory. A local-directory install links the checkout into the profile, so **keep the checkout in place** — deleting or moving it disables the plugin. Git and tarball installs copy the package into the profile's package store; re-run the install command to update them.

### Through Discover (plugin index)

DSH's **Discover** tab browses plugin indexes. This project publishes one in the DSH plugin-index format, so it can be installed from the plugin pages:

1. **Plugins** → **Experimental plugins** → switch on **Custom plugin indexes**.
2. Open the **Discover** tab → **Add index source** and enter:

   ```text
   https://cdn.jsdelivr.net/gh/ChengjieLi28/dsh-conversation-actions@main/index.json
   ```

3. Search for **Conversation actions** and install the listed version. The confirmation shows the commit-pinned Git source the install uses.

The index is a format-1 [plugin market index](index.json); every listed version points at a commit of this repository, so it needs neither an npm registry nor a build step.

### From GitHub

In the GUI: **Plugins** → **Add plugin** → install a third-party plugin → enter `github:ChengjieLi28/dsh-conversation-actions`.

Or from a terminal (quit DSH Desktop first):

```powershell
& 'D:\DSH\resources\runtime\cli\bin\dsh.cmd' plugin --profile desktop add github:ChengjieLi28/dsh-conversation-actions
```

Pin a commit for reproducibility with `github:ChengjieLi28/dsh-conversation-actions#<full-sha>`.

### From a release tarball

Download `dsh-conversation-actions-<version>.tgz` and `SHA256SUMS.txt` from [Releases](https://github.com/ChengjieLi28/dsh-conversation-actions/releases), verify the checksum if you like, then install the file:

GUI: **Plugins** → **Add plugin** → enter the absolute path of the downloaded `.tgz` file.

CLI:

```powershell
& 'D:\DSH\resources\runtime\cli\bin\dsh.cmd' plugin --profile desktop add 'C:\Users\you\Downloads\dsh-conversation-actions-<version>.tgz'
```

A release tarball URL also works as the install spec on the command line.

### From a local checkout

GUI: **Plugins** → **Add plugin** → enter the absolute directory path (for example `D:\workspace\dsh-conversation-actions`).

CLI:

```powershell
& 'D:\DSH\resources\runtime\cli\bin\dsh.cmd' plugin --profile desktop add 'D:\workspace\dsh-conversation-actions'
```

Remove with the matching `plugin ... remove dsh-conversation-actions`.

### Upgrading from 0.1.0

Version 0.1.0 was distributed from this repository under the name `dsh-session-branch`. The rename changes the plugin identity in the profile: remove the old package first (`plugin ... remove dsh-session-branch`), then install `dsh-conversation-actions` as above.

### Upgrading from 0.3.x

0.4.0 declares the DSH 0.4 runtime range and fixes the localized notice for a Workspace-attach failure after branch creation. A linked local checkout picks it up on the next DSH restart; a GitHub or tarball install should be reinstalled at 0.4.0. DSH 0.3.x keeps working with the 0.3.0 release and DSH 0.2.x with 0.2.1; the plugin index still lists both.

### npm

Not published. npm registration is not required for this plugin: use the Git repository or a release tarball. The npm name `dsh-conversation-actions` is currently unclaimed if the project is ever published there.

## Usage

1. Find the point in the conversation history you want to branch from.
2. Right-click it:
   - your own prompt → **Branch from this message (no reply)** or **Branch after this turn (with reply)**;
   - assistant reply / tool card / turn footer → **Branch after this turn (with reply)**.
3. The new Session opens automatically; continue there. The source conversation stays in the sidebar, unchanged.

| Menu action | Cut point | What the branch keeps |
| --- | --- | --- |
| Branch from this message (no reply) | The clicked `user/message` event (inclusive) | History through that message; its assistant reply is dropped |
| Branch after this turn (with reply) | The enclosing `turn/end` event (inclusive) | The whole completed turn |

Notes:

- A running turn only allows the message cut; its turn-end cut is disabled with an explanation.
- The branch and the source are independent Sessions: DSH records no parent link (this matches ordinary forks in current DSH). The only visible relation is the incremented title.
- A branch created from a user message ends that message's turn with the `forked` reason and starts a new turn for your next message.
- Model reasoning effort is not part of the fork prefix: the Host forks with the provider/model selection and the child's first request may use the adapter default effort. Re-select the model/reasoning in the branch if that matters.

## Limitations

- Works inside the Chat view only (Trajectory and other views, the sidebar, and the composer do not respond).
- The menu replaces the browser's native context menu on eligible message rows; links, buttons, inputs, editable areas, and images keep their own menus.
- Mouse/trackpad right-click only. Keyboard users can still use DSH's built-in branch button at the end of a completed turn.
- Subagent conversations (for example a child agent open in the right sidebar) cannot be branched.
- The browser half locates the clicked row through Chat's existing DOM anchors (`data-conversation-session`, `data-chat-flow`, `data-chat-node-key`) and reads the row's durable sequence from the public Chat snapshot. A future DSH release that renames those anchors may require updating the selector constants in [`client.js`](client.js).

## How it works

- **Host half** ([`index.js`](index.js)) is deliberately empty: branch creation is an existing Session Controller remote.
- **Browser half** ([`client.js`](client.js)) is a no-build classic script loaded through `window.__ModuleLoader__.load({ id, factory })`. It listens for `contextmenu` on message rows, contributes a private `chatBranch` target to DSH's shared context menu (`ctx.contextMenus`), localizes its copy through `ctx.locale`, forks with `ctx.sessions.fork({ sessionId, atSeq, increaseTitle: true })`, and opens the child with `ctx.uiWorkspace.openSession(childId)`.
- Failure feedback is localized for migration-required sources, unavailable cut points, missing permissions, workspace attach failures, and post-create navigation failures; a rename failure after creation still opens the created branch.

## Development

Requires Node.js 24+ for the tests. The plugin itself needs no build.

```sh
node --check index.js
node --check client.js
node test/plugin.test.cjs
```

The unit tests load the browser artifact with a fake DOM and a fake Client context and cover the right-click gesture, both cut points, menu actions, fork parameters, navigation, permission/disabled states, failure feedback, and listener cleanup.

The pre-install validator additionally needs a DSH installation on the same machine (it imports DSH's own bundle/patch/detail libraries from the packaged app). Run it with DSH Desktop's Electron-as-Node executable, for example on Windows:

```powershell
$env:DSH_DESKTOP_NODE_EXECUTABLE = $env:DSH_NODE_EXECUTABLE
& 'D:\DSH\resources\runtime\bin\node.cmd' scripts\validate-bundle.mjs .
```

CI runs the syntax checks and unit tests on Node 24 ([workflow](.github/workflows/ci.yml)).

### Releasing

Update `version` in `package.json` and the top section of `CHANGELOG.md`, commit and push `main`, then push a matching tag (the tag must be `v` plus that exact version, for example `v0.4.0`):

```sh
git push origin main
git tag v<version>
git push origin v<version>
```

The [Release workflow](.github/workflows/release.yml) verifies that the tag matches `package.json`, runs the tests, packs `dsh-conversation-actions-<version>.tgz`, writes `SHA256SUMS.txt`, and publishes the GitHub Release with both files. It then adds the new commit-pinned version to [`index.json`](index.json) on `main` (reading `engines.dsh` and the plugin copy from the tagged commit) and purges the jsDelivr cache, so Discover lists the release shortly after publishing. No npm account is involved.

## Compatibility

Targets DSH `0.4.0-rc.1` and declares `engines.dsh: ^0.4.0-rc.1`, so DSH refuses the bundle outside the 0.4 line instead of loading it blindly. DSH `0.4.0-rc.1`'s bundle validator accepts the package, the unit tests pass, and the 0.3.0-rc.1 → 0.4.0-rc.1 upgrade guides and 0.4 sources were audited. The guides do not change the surfaces this plugin uses: the Chat DOM anchors (`data-conversation-session`, `data-chat-flow`, `data-chat-node-key`), the context-menu service, the Client `ctx.sessions.fork` options this plugin sends (`sessionId`, `atSeq`, `increaseTitle`, `onCreated`; the `session.fork` Remote itself accepts `sessionId`, `atSeq`, and optional `allowMigration`), the locale service, `uiWorkspace.openSession`, `remoteAccess.source`, and the Conversation/Chat snapshots are unchanged. `ChatSnapshot.legacy` was removed but this plugin never used it; `session.fork` lost its `origin` option but this plugin never sent it; the new "stored events only" fork cut is what the built-in Chat branch action uses too (the plugin surfaces `session/fork-unavailable` as a localized notice). DSH 0.4 therefore needs no further compatibility change beyond the manifest range; the Workspace-attach notice fix aligns failure feedback with the 0.4 Client wrapper behavior. Live browser/fork verification still requires restarting DSH onto 0.4.0-rc.1 (a linked bundle loads at startup), so run a quick right-click branch smoke test after restarting; the browser half still depends on those Chat DOM anchors and public Client services — see [Limitations](#limitations) for the upgrade risk.

## License

MIT — see [LICENSE](LICENSE).
