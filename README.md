# Home Assistant custom cards

The source in `src/` builds into `dist/`. Choose a home with data files in `config/`.
The [profile guide](config/README.md) explains the floor plan, room and device settings, testing
and deployment. Profiles are selected at build time. A new checkout uses the fictional example.

Everything copied to Home Assistant's `www` is readable without signing in, including the
selected entity IDs and SVG in the compiled cards. Keep secrets out of profiles and make a
private backup of your own configuration. Never edit the deployed bundles by hand.

## Workflow

```
npm install                once (and npx playwright install chromium, for the tests)
npm run build              builds every card into dist/, minified, with shared code in dist/chunks/
npm run typecheck          checks the TypeScript browser and Node projects
npm test                   builds and runs unit, browser behavior and snapshot checks
npm run test:behavior      builds and runs just the browser behavior checks
npm run test:update        builds and accepts the current output as the new snapshots
npm run doctor             audits the selected profile and current dist/ against HA (read-only)
npm run deploy             builds, tests and puts the changed cards into HA (-- --dry-run only says what would change)
```

1. Change `src/`.
2. Run `npm test`. Review each changed snapshot with `git diff --no-index -- <file> <file>.new`.
   For an intentional change, run `npm run test:update` and confirm the result with `git diff` and
   `npm test`.
3. Commit and push to `main`.
4. `npm run deploy`, then hard refresh the dashboard (the phone app: pull down or restart).

To undo a deployed change: `git revert` the commit, push, and deploy again.

## Cards

| Card | File | Lovelace type |
|---|---|---|
| Home Map | `floorplan-panel` | `custom:floorplan-panel-card` |
| Overview | `overview-panel` | `custom:overview-panel-card` |
| Room panel | `living-room-panel` | `custom:living-room-panel-card` |
| Lights | `lights-panel` | `custom:lights-panel-card` |
| Vacuum | `vacuum-panel` | `custom:vacuum-panel-card` |
| Individual cards | `fancy-cards` | `custom:fancy-hero-card`, `custom:fancy-washer-card`, `custom:fancy-climate-card`, `custom:fancy-rooms-card`, `custom:fancy-vacuum-card`, `custom:fancy-music-card` |

Each card is a folder in `src/cards/` (built to `dist/<name>.js`, served as `/local/cards/<name>.js`).
The cards are built together: code two or more of them use goes into shared files in `dist/chunks/`
(served from `/local/cards/chunks/`), which the card files import. HA loads every card file on every
dashboard, and the browser loads a shared file once. A chunk's name holds a hash of its contents.
Each card's `index` module registers its custom element. Most separate Home Assistant state in
`model`, HTML in `view`, CSS in `styles` and default entities in `config`. Code used by more than one
card belongs in `src/shared/`.

## Controls and screen sizes

On compact screens (under 940 CSS pixels wide or 620 high), tap a room to adjust its lights.
The map keeps showing the light glow. Individual fixture buttons remain available below the plan.
Tall screens rotate the plan. Short and near-square screens keep it horizontal.
The lock chip names the command it sends. Transitional, offline and jammed locks open details
or show status only. Lock and unlock still take one tap.

Home Map's All off targets the fixtures on the drawing that report on. Lights panel's
All lights off targets groups and extras from rooms in roomOrder. Overview counts individual
HA lights and its buttons run the scripts you configured. Choose the same lights in the plan
and room groups for identical coverage.

## Where to make changes

- Change household data in your private profile. See [config/README.md](config/README.md).
  The build validates it in `config/load.mts` and supplies it to the cards through `src/shared/profile.ts`.
  Use stable room IDs to join the plan and devices.
- For map state and redraw dependencies, start in `floorplan-panel/model.ts`. The renderer takes
  a model and returns the active lamps. Route taps in `actions.ts` and keep gestures with their controls.
- Add Overview sections in `overview-panel/layout.ts` and `sections.ts`. Small sections compare
  rendered HTML. If a section uses a custom key, cover each display dependency in a behavior test.
- Music hosts import `shared/music.ts`. Inside `shared/music/`, import individual modules directly
  to avoid circular dependencies. The map and Overview use the same `shared/laundry/` controller and
  view. The map's popup can run with the map bundle alone and its imported chunks.
- Use one `HistoryRequest` per independent history stream and a `ForecastFeed` for weather.
  Cancel requests and close subscriptions on reconfiguration and disconnect. A late response from
  a previous configuration must never update the new view.

## Tests

`test/fixtures/<card>.mts` describes a card's scenarios: fictional HA states (`test/states.mts` and the example profile) and the card's config. For each scenario the test records the card's HTML and taps each
control once per card (a control is tapped again when its label changes), recording service calls,
toasts and what changed. The options are listed at the top of `test/run.mts`.

Use Node 24 and the Chromium revision installed by Playwright. You can run each layer separately.

- `node --test 'test/unit/*.test.mts'` checks logic such as sensor expiry, command rollback and shower
  timing. The tests can advance the clock without waiting for real time to pass.
- `npm run test:behavior` runs the checks in `test/behavior.mts` against built cards with a fake HA.
  Each check starts with a fresh fixture. For example, the lock test checks both the displayed label
  and the exact service call from one click. The music test changes one attribute at a time on a
  mounted card. Snapshot updates cannot rewrite these assertions.
- After `npm run test:behavior`, `node test/run.mts overview-panel` runs the browser checks and snapshots for one
  panel. A missing or changed baseline fails the run and produces a proposed `.new` file.
  Only an explicit `--update` writes baselines. The runner rejects duplicate scenario names,
  orphaned snapshots and missing fixtures. When intentionally retiring a scenario, review and
  remove its baseline and adjust the minimum in `test/coverage.mts` if necessary.

The Dashboard tests workflow runs `npm ci` and the same full suite on GitHub for pull requests
and pushes to main. Failed snapshot comparisons are available as artifacts for seven days.
The workflow has read-only repository access and no deployment step.

## Deploying

`npm run deploy` checks for uncommitted changes to source, tests, build and deployment scripts or
package files. It also checks whether the branch is ahead of or behind its upstream.
`-- --force` overrides Git checks only. Every real deploy runs the same build and tests as
`npm test` before copying any files or updating HA resources. A failed test stops deployment.
`-- --dry-run` warns about Git problems and only builds to preview the changes.

The deployment WebSocket allows 15 seconds for authentication and each request. If it
disconnects or times out, deployment fails and reports the error. Check HA connectivity and
rerun the deploy to reconcile any files and resources already updated.

The script compares deployed files byte for byte, including existing hashed chunks. It stages
replacements beside each destination and renames them after checking the write. It verifies
that HA serves the correct chunks before replacing entry points, then verifies the entry
points before updating existing resources matched by URL. Rerun after an interrupted copy
to repair incomplete files.
Keep `HA_TOKEN` in the environment. Set `HA_URL` and `HA_WWW` or use a private `deploy.json`.
Use a dedicated cards directory because deployment removes obsolete shared chunks.

After building, use `npm run doctor` with HA_TOKEN and your deployment URL. It reports
missing or unavailable entities, on/off-only lights, differences in light coverage, configured
navigation paths, dashboard usage and registered versions. It does not send commands.
An unavailable washer control can be normal when the machine is off.

To omit Fancy cards on an installation that does not use them, set `"fancy": false`
in deploy.json and skip its initial registration. The build still tests all six bundles.
Deployment keeps existing registrations up to date until you remove the unused resource in HA.

For a first installation, copy `dist/chunks/` and the six `dist/*.js` files into a dedicated
`www/cards/` directory and register each entry point in Home Assistant as a JavaScript module
using its address from `dist/versions.json`. Add the desired custom cards to your dashboards.
Leave hardware-specific pages out if you do not own those devices.
