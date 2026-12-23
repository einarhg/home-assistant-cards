# Testing and deploying

The rules for changes are in [AGENTS.md](../AGENTS.md). How the code is organised is in
[architecture.md](architecture.md).

## Building

`npm run build` compiles the [cards](../src/cards/) into minified modules in `dist/`, and the code they share into
`dist/chunks/`. A chunk's name holds a hash of its contents. `npm run typecheck` checks the browser and the Node.js code
separately.

## Tests

Run `npm test` before pushing. It checks types, runs the unit, behaviour and snapshot tests, and mounts the cards with
both the studio and the selected profile. What doesn't depend on each other runs side by side, in half a minute.

- `node --test 'test/unit/*.test.mts'` runs the unit tests.
- `npm run test:behavior` builds the fixtures and checks interactions in Chromium.
- After that build, `node test/run.mts overview-panel` checks one card and its snapshots.

[Fixtures](../test/fixtures/) define scenarios. The [runner](../test/run.mts) records HTML, service calls, notifications
and what changes after taps. Read **every** proposed snapshot with `git diff --no-index -- <file> <file>.new` before you
run `npm run test:update`. Check the update with `git diff` and run `npm test` again. When you retire a scenario, remove
its snapshot and adjust the [smallest number of scenarios](../test/coverage.mts).

GitHub runs the tests on pull requests and on pushes to `main`. It keeps the output of failed comparisons for seven
days.

## Deployment

Deploying is always done by hand. Nothing goes out on a push.

Keep `HA_TOKEN` in the environment. Set `HA_URL` and `HA_WWW` there too, or save the target in your private profile's
`deploy.json`. Environment variables win.

```json
{
  "url": "http://homeassistant.local:8123",
  "www": "/mnt/ha/www/cards"
}
```

| Command | What it does |
|---|---|
| `npm run doctor` | Checks the current build and profile against live entities, light coverage, dashboard paths and resource versions. Changes nothing |
| `npm run deploy -- --dry-run` | Builds, and says what would change |
| `npm run deploy` | Checks Git, runs all tests, copies and verifies the files, and updates the addresses of existing resources |

Commit and push to `main` first: the script refuses anything but GitHub's `main`, and the bundled example homes.
`-- --force` skips only the Git checks. Deploying removes chunks that no card uses any more. Keep the cards folder for
this project alone, and never edit deployed files by hand.

To leave out the Fancy cards, add `"fancy": false` to `deploy.json` and skip or remove their resource. A resource that is
still registered keeps getting updates. The tests cover all six modules either way.

Afterwards, reload the dashboard without the cache, or restart the app. Check the new `?v=` addresses, that the cards
draw, and the browser's console. If a deployment stops midway, check the connection and run it again: it repairs what is
incomplete. To go back, revert the commit, push and deploy again.
