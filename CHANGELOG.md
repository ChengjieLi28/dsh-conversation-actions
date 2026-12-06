# Changelog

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
