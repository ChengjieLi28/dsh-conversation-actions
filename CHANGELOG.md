# Changelog

## 0.4.0 — 2026-12-27

- DSH 0.4 support: targets DSH `0.4.0-rc.1` and declares `engines.dsh: ^0.4.0-rc.1`. DSH `0.4.0-rc.1`'s bundle validator accepts the bundle, and the 0.3.0-rc.1 → 0.4.0-rc.1 upgrade guides (v0.3.0-rc.1..rc.4, v0.4.0-alpha.1..alpha.3) and 0.4 sources do not change the surfaces this plugin uses:
  - Chat still publishes `data-conversation-session`, `data-chat-flow` and `data-chat-node-key`, and the Chat node payloads still carry `data.seq` for user messages and `location.turn.end.seq` for completed turns.
  - `ChatSnapshot.legacy` was removed; this plugin only uses `nodes.get`, node visibility and node locations.
  - The Client `ctx.sessions.fork` still accepts `sessionId`, `atSeq`, `increaseTitle` and `onCreated` (the `session.fork` Remote itself accepts `sessionId`, `atSeq` and optional `allowMigration`); the removed `origin` option was never sent. The new "stored events only" cut matches the built-in Chat branch action, which sends the same `turn/end` seq; `session/fork-unavailable` is surfaced as a localized notice.
  - `contextMenus.register/open/notify`, `locale.register/bind`, `remoteAccess.source`, `uiWorkspace.openSession`, `uiConversation.binding(...).snapshot.views.get('chat')`, and the client module loader format (`window.__ModuleLoader__.load`) are unchanged.
  - The 0.4 workspace-environment and Cordis associated-service-key changes do not touch this plugin (plain service names, `openSession(SessionId)` only).
- Fixed the localized notice for a Workspace-attach failure after branch creation: `ctx.sessions.fork` calls `onCreated` before throwing `session/workspace-attach-failed`, so the plugin now reports `notice.workspaceFailed` and still opens the created branch instead of showing the generic failure notice. Added a unit test for this path.
- 0.3.0 was refused on DSH 0.4.0-rc.1 (`incompatible-version`) because its range stopped at 0.3. DSH 0.3.x users keep the 0.3.0 release and 0.2.x users the 0.2.1 release.
- Release tooling: the Release workflow now reads `package.json` and the locale copy for the new index entry from the tagged commit, so a `main` that lags the tag cannot publish stale `engines.dsh`; it also states the DSH requirement in the release notes. `scripts/make-market-index.mjs` only invokes `git rev-parse HEAD` when `--commit` is omitted, so explicit-argument generation works outside a Git checkout.
- Validation note: this release was validated statically against DSH `0.4.0-rc.1` (DSH bundle validator, unit tests, source/upgrade-guide audit); a live browser/fork smoke test requires restarting DSH with the linked bundle and is still recommended.
- Updated README requirements, compatibility notes and release instructions.

## 0.3.0 — 2026-12-13

- DSH 0.3 support: verified against DSH `0.3.0-rc.1`. The client module loader (`window.__ModuleLoader__.load`), the context-menu service (`register`/`open`/`notify`), the `session.fork` remote and its `atSeq`/`increaseTitle` options, the locale service, the Conversation/Chat snapshots, and the Chat DOM anchors used for hit-testing (`data-conversation-session`, `data-chat-flow`, `data-chat-node-key`) are unchanged by the 0.2.3/0.3.0 upgrade guides, so no plugin behavior change was needed. The new slot item/factory/hoc DOM roots do not affect attribute-based `closest()` lookups.
- Declared `engines.dsh: ^0.3.0-rc.1` so DSH checks the runtime range; plugin-index versions now carry the same requirement. DSH 0.2.x users can continue with the 0.2.1 release.
- Updated the README requirements and compatibility notes and the marketplace-index generator.

## 0.2.1 — 2026-12-06

- Added a DSH plugin market index ([`index.json`](index.json), format 1) so the plugin can be discovered and installed from the **Plugins → Discover** tab after adding the index URL.
- Added [`scripts/make-market-index.mjs`](scripts/make-market-index.mjs) to generate or update the index locally from `package.json`, the locale files, and a commit.
- The Release workflow now adds each release's commit-pinned version to `index.json` on `main` and purges the jsDelivr cache after publishing the GitHub Release, so Discover lists a release shortly after it is published.
- No plugin behavior change.

## 0.2.0 — 2026-12-06

- Renamed the package from `dsh-session-branch` to `dsh-conversation-actions`, the plugin title from "Session branch" to "Conversation actions", and the internal row/menu-contribution ids accordingly. The plugin now presents itself as message-level conversation actions rather than another session-branch plugin.
- No behavior change: right-click message branching and copy-selected-text work exactly as in 0.1.0.
- Distribution: the GitHub repository plus a GitHub Release tarball (`dsh-conversation-actions-0.2.0.tgz` with `SHA256SUMS.txt`); npm publishing is not required. Pushing a `v*` tag now builds, tests, packs, and publishes the release automatically.
- Existing installs of the 0.1.0 name must be removed and the new package installed; the rename changes the plugin identity in the profile.

## 0.1.0 — 2026-12-06

- Initial release.
- Right-click a message in the Chat transcript to branch a new Session from that exact point.
  - **Branch from this message (no reply)**: cut at the clicked user message.
  - **Branch after this turn (with reply)**: cut at the enclosing completed `turn/end`.
- New Sessions inherit the exact durable event prefix, working directory, Workspace, and agent preset; titles are incremented and the branch opens immediately.
- Copy selected text from the same menu, with localized success/failure feedback.
- Localized disabled states and failure feedback (running turn, missing fork permission, migration-required source, unavailable cut point, Workspace attach failure, post-create navigation failure).
- Plain-JS browser half (no build step), empty Host half, English and Chinese UI copy, plugin icon and detail page.
- Unit tests with a fake DOM/Client context and a pre-install bundle validator.
