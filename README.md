# Home Assistant custom cards

The flat's custom dashboard cards. The source is in `src/`; `npm run build` bundles each card into one
file in `dist/`, with the code the cards share in `dist/chunks/`, and `npm run deploy` puts those into
HA's `/config/www/cards` (`H:\www\cards` on the PC).

- GitHub `einarhg/home-assistant-cards` (private) is the home of the project.
- The working copy is `C:\Users\User\OneDrive\Documents\programming\home-assistant-cards`.
- Never edit `H:\www\cards` by hand: the next deploy overwrites it.
- Anything in `www` can be downloaded without logging in to HA. Keep passwords and tokens out of cards.

## Workflow

```
npm install                once (and npx playwright install chromium, for the tests)
npm run build              builds every card into dist/, minified, with shared code in dist/chunks/
npm test                   builds, runs the unit tests (test/unit/), then renders every card with fake
                           data and compares with test/snapshots/
npm run test:update        builds and accepts the current output as the new snapshots
npm run deploy             builds and puts the changed cards into HA (-- --dry-run only says what would change)
```

1. Change `src/`.
2. `npm test`. When the output is meant to change, `npm run test:update` and read the snapshot
   changes in `git diff`.
3. Commit and push to `main`.
4. `npm run deploy`, then hard refresh the dashboard (the phone app: pull down or restart).

To undo a deployed change: `git revert` the commit, push, and deploy again.

## Cards

| Card | Dashboard | Source and file | Resource ID |
|---|---|---|---|
| Home Map | home-map | `floorplan-panel` | c7d7db40f9d74c70a985d11115db5729 |
| Overview | system-overview | `overview-panel` | fa3ac629412d4a0c92a2b820e74d100c |
| Living Room panel | living-room | `living-room-panel` | ac16f39a6e9644d0ab4643b963112cb5 |
| Lights panel | dashboard-test | `lights-panel` | dd880b966d374dedb59e5adfa37fb96a |
| Vacuum panel | vacuum-map | `vacuum-panel` | f9378433af9a4960b954608253e6537b |
| Fancy cards (hero, washer, climate, rooms, vacuum, music) | none | `fancy-cards` | c37122f228324cca9f3ec522e6d9b04a |

Each card is a folder in `src/cards/` (built to `dist/<name>.js`, served as `/local/cards/<name>.js`).
The cards are built together: code two or more of them use goes into shared files in `dist/chunks/`
(served from `/local/cards/chunks/`), which the card files import. HA loads every card file on every
dashboard, and the browser loads a shared file once. A chunk's name holds a hash of its contents.
Its `index.js` says what the card is and lists its files; most split reading HA (`model.js`) from HTML
(`view.js`) and CSS (`styles.js`), with default entities in `config.js`. Code that more than one card
uses is in `src/shared/`, one file per topic (each starts with a comment saying what it holds). Use
it rather than copying: something used by two cards goes there.

## Tests

`test/fixtures/<card>.mjs` describes a card's scenarios: fake HA states (`test/states.mjs` holds the flat's
real ones) and the card's config. For each scenario the test records the card's HTML and taps each
control once per card (a control is tapped again when its label changes), recording service calls,
toasts and what changed. The options are listed at the top of `test/run.mjs`.

Snapshots only show that output changed, not that it is right. Logic that can be checked on its own
(geometry, light, text) gets unit tests in `test/unit/*.test.mjs` (Node's test runner, no browser):
`node --test test/unit/*.test.mjs` runs only those.

## Deploying

`npm run deploy` first checks git: it refuses when `src/`, `build.mjs` or the package files have
uncommitted changes, or when the branch is behind its upstream (that would put back older code that
someone else deployed) or ahead of it (not pushed). `-- --force` deploys anyway, for trying something
out; `-- --dry-run` only warns. Then it builds every card, so what goes out is exactly that commit.

It copies the chunks HA doesn't have yet to `H:\www\cards\chunks` (before the card files, so a card
never imports a missing one). For each card whose built file differs from the one in `H:\www\cards`, it copies it there,
points the card's dashboard resource at the new address `/local/cards/<card>.js?v=<version>` (the
version changes with the file, so browsers fetch the new one), and checks that HA serves it and the
chunks. Last it removes the chunks no card uses any more. The cards share code, so they are always
deployed together.

The resource change needs an HA long-lived access token. Once: in HA, your profile > Security >
Long-lived access tokens > Create token, then in PowerShell:

```
[Environment]::SetEnvironmentVariable('HA_TOKEN', 'paste-token-here', 'User')
```

Terminals opened after that have it. The token can do anything in HA: never put it in the repo or in
`www`. Optional: `HA_URL` (default `http://10.0.0.11:8123`), `HA_WWW` (default `H:/www/cards`).

Without the script: copy `dist/chunks/*` to `H:\www\cards\chunks\`, then every `dist/<card>.js` to
`H:\www\cards\`, and set each card's resource address (Settings > Dashboards > ⋮ > Resources) to the
one the build printed.
