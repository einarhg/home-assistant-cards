# Testing and releasing

The rules for changes are in [AGENTS.md](../AGENTS.md). How the code is organised is in
[architecture.md](architecture.md). See the [engineering quality standard](engineering-quality.md) for acceptance
criteria and baseline measurements.

## Try it

Use Node.js 24 from the repository root. CI and release verification use the exact version in
`.node-version`. This example uses a POSIX shell.

```sh
npm ci
npx playwright install chromium
mkdir -p test/out
npm test > test/out/first-run.log 2>&1 && npm run plan -- townhouse
```

The last command draws the example home in `config/townhouse/preview/` if the tests pass.
On PowerShell, use `New-Item -ItemType Directory -Force test/out`, then `npm test *> test/out/first-run.log`.
Check `$LASTEXITCODE` before drawing the example. Keep [a separate log per run](#tests).

## Commands

| Command | What it does |
|---|---|
| `npm test` | Type checks, build, unit tests, Chromium and home checks under [Tests](#tests) |
| `npm run test:accessibility` | [Accessibility checks and offline test page](#accessibility-on-a-device) |
| `npm run test:performance` | [Climate history and wall panel measurements](#performance) |
| `node test/lifecycle.mts` | Gives cards forty other accounts and connections, and looks for subscriptions, listeners and timers that stay, after `npm run build` |
| `node test/outside.mts` | Draws every scenario with nonsense in the states and answers of Home Assistant. `SEED=7` before it gives other nonsense |
| `node test/spoken.mts` | Checks that the name of every control has the words in it that stand on it, after `npm run build` |
| `node test/device.mts` | [Measures the cards on a real device](#on-a-real-device), after `npm run build` |
| `npm run build` | Makes `dist/home-cards.js` |
| `npm run settings -- check local` | Validate a local [settings folder](../config/README.md#folders) |
| `npm run settings -- inspect local` | [Machine-readable diagnostics](../config/README.md#inspect-before-saving) without live access |
| `npm run settings -- pull`, `push`, `recover` | [Sync or back up](../config/README.md#changing-it) live settings |
| `npm run report` | Check installed settings against Home Assistant. Use `-- --draft` for a new home or `-- --candidate` for a local draft |
| `npm run plan` | Checks the floor plan, says how big each room is, and draws it. [More](floor-plan.md) |
| `npm run reference` | Makes [settings.md](settings.md) and the JSON Schema from the rules |
| `npm run pictures` | Draws the [pictures in README.md](#the-page-in-the-marketplace), after `npm run build` |
| `npm run release` | Says what is new since the last [release](#releases). With `-- patch`, `minor`, `major` or `test` it publishes one |

See [folder selection](../config/README.md#folders) for offline tools. Live commands always use `local`.

## Accessibility on a device

`npm run test:accessibility` builds [an offline page](../test/accessibility.mts) at `test/out/accessibility.html`.
It checks Chromium's accessibility tree for the name, role and current slider value, 320 CSS pixel reflow, 4×
visual zoom and one command per emulated tap and key press. The room form also has keyboard and reflow checks
in the browser suite. Browser emulation cannot confirm how a screen reader speaks or how a device handles gestures.

Open the generated file locally on the device under test. It has the Lights card, the Home Map and the settings of a made-up home, with square
icon placeholders. Lights answer a command as real ones do. It blocks network connections and logs commands below the card. The room panel
isn't in it: [it is for a fixed screen](engineering-quality.md#what-comes-next).

1. At 400% desktop zoom from 1280 CSS pixels, check that each page fits without horizontal scrolling.
   Tab through the controls. Focus must be visible. On Lights, Arrow Left on the Kitchen slider should log one command at 98%.
2. With VoiceOver, NVDA or TalkBack, navigate by control. Check for “Kitchen lights off” as a button and
   “Kitchen brightness” as a slider at 100. Activate the button and listen for one announcement from the output.
   On the Home Map open a room, change its light and close it. In the settings open a room and go back.
3. With the reader off on a touch device, reload, tap the same button and check for one touch command.
   Swipe vertically through the rooms. Scrolling must leave the command count unchanged. Repeat in landscape.
4. Record device, OS, browser, reader, zoom, input method and any missed or duplicate announcements or actions.

## Performance

Run `npm run test:performance` separately with Chromium installed. It reports bundle size before and after gzip
and the time from mounting to the first map frame. It checks requests for each cold and warm view and for leaving the month early. It measures the climate model with twelve
thermostats and twelve temperature sensors, five-minute readings and 1 ms simulated transport. A cold month adds
175 queries to the day's two (174 sample times and one statistics request). A return within the hour adds none.
The test checks counts and concurrency. Times include generating the replies and vary by machine.

### On a real device

`node test/device.mts --old <another home-cards.js>` serves a made-up home to a device in the same network, such as a panel on
a wall, and says which address to open there. After a tap on Start the page goes on by itself. Nothing is installed. Keep the screen
on: a case during which it went dark counts as failed and comes again. Stopped and started again, it goes on where it was.

It measures the room panel, the same with [plain glass](cards.md#room-panel) and the Home Map in snow, both builds in turn:

- `start`: 30 loads each, from opening the page until the card is drawn. The room panel also with a round trip of 40 ms (`near`), and of 150 ms at
  5 Mbps (`far`). Every load fetches the cards anew, without the browser's cache.
- `use`: opening a page or sheet, a tap and a drag until the change is drawn, an update from Home Assistant, and the time between frames.
  These taps come from the page. They leave out what the touch screen itself takes.
- `touch`: somebody taps for a minute, which starts with the first tap. The page waits for that. How late a touch arrives, how far the finger slips, and which taps are lost.

Results are in `test/out/device/summary.json`, in milliseconds. The same address with `/soak` runs until it is stopped and reports every ten
minutes. `soak.jsonl` also says when the page was opened, hidden or closed, and when it went silent without a word, as one that crashes does.
`--then-soak` goes on with that by itself after the measurements.
`--check` tries a short round in Chromium on this computer.

Run `node test/integration/climate-strategies.mts` to compare point samples with bounded one-day windows.
The comparison uses the same thermostat sample times, includes unavailable readings and a retention boundary,
and asserts that both strategies produce the same samples. It records request count, reply bytes, concurrency,
local computation and modeled network time in `test/out/climate-strategies.json`. Network time models sequential
batches with one round trip per batch and a shared throughput limit. It omits Home Assistant processing.
Five-minute records cost 149,274 thermostat reply bytes with 174 point reads and 5,235,051 bytes with 29 windows.
At 150 ms and 5 Mbps that models 2.49 s for points and 8.83 s for windows. Two-hour records cost 224,235 bytes
with windows and favor them on the constrained profile. The cards retain point sampling for dense histories.

A second check mounts the snowy Home Map, warms up for 48 hourly updates, then sends another 720. Every five
simulated days it collects garbage and records retained heap, DOM nodes, listeners and canvas pixels. The final
sample allows growth under 8 MiB, 1,000 nodes and 100 listeners, and at most double the canvas area. These are
regression limits for this fixture. The timing measures synchronous state updates. Accelerating the clock does
not measure a month of real timers, battery consumption, painting or GPU use on a tablet.

## Home Assistant Core

On Linux with Python 3.14, create a disposable virtual environment, install the version of Home Assistant
pinned in [the test workflow](../.github/workflows/test.yml), and run `python test/integration/core.py` from the repository.
The test starts Core with a temporary configuration and loads the blueprints through the Core loader.
It needs no credentials or HTTP listener. It uses real service calls, helpers, triggers and scenes with a test
light and simulated sensor changes. Allow a little over two minutes for both power thresholds.
This job runs separately from the Node checks.

### Authenticated frontend

The frontend job uses the minimum Home Assistant version from the setup guide and the Core version pinned in CI.
It provisions a disposable container, registers the single-file resource, onboards a fictional administrator and signs in
a second account with ordinary permissions. Chromium verifies the initial settings view, mounts every card, checks
access to settings and tests a settings write, stale edit refusal, resident WebSocket reconnection and reload.
The same tab signs in as the resident and then as the administrator again, retaining card storage and checking write access.
A second view mounts two copies of one washer. Both must fall back after a module throws, use the corrected module,
bypass it in recovery mode and use it again on a normal load.
An error or a rejection that nobody handled fails the check. `test/integration/rejections.mts` lists the few that Home Assistant's own
frontend leaves behind, by version: they are printed and don't count. Add one only after showing that it isn't from the cards.
The frontend job uploads its log for each version. To reproduce with Docker and Playwright Chromium installed,
build first and run `node test/integration/frontend.mts 2026.12.3`. The test binds a random loopback port,
generates temporary credentials and removes the container and its volumes on exit.

What [a hot tub is doing](devices.md#what-a-hot-tub-is-doing) is worked out by its automation alone. `test/integration/hot-tub.json` has made-up draws and
what it has to say to them. Change a rule in the blueprint, and add a case there.

## Tests

Run `npm test` before pushing. Save full stdout and stderr for each run under `test/out/` with a fresh filename.
Check the exit status. Read the summary and the excerpts needed to diagnose failures.

The default suite uses the three public examples. Set `CARDS_TEST_LOCAL=1` explicitly to include a private home
in module and browser tests. Review the private code first. These checks can execute it in Node and in a browser.
Documentation tests check relative Markdown links against tracked paths and headings. They also compare the
setup guide's minimum Home Assistant version with Marketplace metadata and validate its settings version.

| Stage | Checks | Focused run |
|---|---|---|
| Build | Browser and Node types, bundle and unit tests in parallel | `npm run typecheck`, `npm run build`, `node --test "test/unit/*.test.mts"` |
| Chromium | HTML and CSS snapshots, tap results and behaviour | `node test/run.mts lights-panel` or `npm run test:behavior` |
| Language and names | Translations, layout, escaping and unusual names | `node test/languages.mts lights-panel`, `node test/names.mts lights-panel` |
| Homes and collections | Each card with populated and empty states, settings changes and collection actions on two hosts | `node test/homes.mts studio`, `node test/collections.mts` |

Run `npm run build` before invoking individual browser scripts. Tests use fixtures and do not send commands to a live home.

Cards with many behaviour checks can use a larger share of the same browser page limit.
Timing-sensitive Chromium checks finish before the home and text checks start. With at least 12 logical processors
available to Node, the language and unusual-name checks run side by side. Each uses up to eight pages. On smaller
machines they run in turn. The log gives elapsed seconds for each command. Parallel times overlap.

### Review snapshots

[Fixtures](../test/fixtures/) define scenarios: a home, its states, and what to tap first. Most start from
`config/example` and [its states](../test/states.mts). `home` changes its settings, and `base: 'townhouse'` takes the
other home. They are in English. The [runner](../test/run.mts) records HTML, however its template is written: without
comments, and with the attributes of each element in one order. And for every tap its service calls, notifications and
[the elements that it changed](../test/changes.ts): how many went and came, and the first of them. Its pages ask for less
movement, so that nothing is recorded halfway: what moves has behaviour checks. In those, the weather behind the plan is painted but hidden, unless a
check has `moves`: a browser without a graphics card would be busy with nothing else.

The runner chooses controls in fixture order. It sends a scenario to the browser once for up to six controls, each
with its own copy of the inputs and a fresh card. Groups with long waits start early and results keep their original order.

1. List the changed snapshots from the test log. The runner writes `.new` files beside the baselines in `test/snapshots/`.
2. Before accepting anything, review every candidate against its baseline with `git diff --no-index -- <baseline> <baseline>.new`.
   Read new baselines in full. Use `git diff -- <path>` for tracked changes. Review one or a few files at a time.
3. Resolve unexpected differences first. Only then run `npm run test:update`, inspect the tracked diff and rerun `npm test`.
   Use snapshots for comparison. When retiring a scenario, remove its snapshot and update [coverage](../test/coverage.mts).

### Other browsers

`npm run test:behavior -- --webkit` does the behaviour checks in Safari's engine, the one on iPhones and iPads. Do it when
you change how a card is laid out or takes a touch. It needs `npx playwright install webkit` once. A test can't drag with a
finger there, so those that do are skipped. Don't go by Playwright's `tap()` in it: unlike an iPhone, it sends no click to a
card that listens on its shadow root.

`npm run test:behavior -- --firefox` does them in the Firefox installed on your computer, in an empty profile. Do it when you change
a style that depends on something else on the page (`:has`), or glass: Firefox gets no blur, so what lies over text has to be solid
there. Checks that drag with a finger or ask for less movement are skipped in Firefox.

[GitHub Actions](../.github/workflows/test.yml) splits each browser's work between two machines on pushes to main
and on pull requests. Each card stays on one machine, balanced by the number of behaviour checks. For the same
Firefox build locally use `npx playwright install firefox` and `npm run test:behavior -- --firefox --bundled`.
Chromium owns the snapshots. Its first half also runs unit, home, collection, unusual-name,
[accessibility](#accessibility-on-a-device) and [performance](#performance) checks, and the structure, the short round of
[the device check](#on-a-real-device) and two builds that have to be the same. The second checks every
language, what stays behind (`lifecycle.mts`), nonsense from outside, the names of controls and the climate strategies. Use `npm test -- --shard=1/2` or `npm test -- --shard=2/2` to reproduce either half of the main suite.
Plain `npm test` runs both halves together as before. The isolated
[Core test](#home-assistant-core) runs separately on Linux.

All of this runs in the newest browsers. Before you use CSS that is newer than what [the guide promises](setup.md), change the promise
or find another way: no test notices.

Aim pointer checks at the center of a step. Test how boundary values round in the unit suite. For keyboard activation of a native button,
use `enterOnButton`. Firefox runs one page at a time because a competing tab can take focus between key
down and activation or interrupt a pointer drag. Use `inNoTime` to hold the clock still when measuring a
short-lived message across a viewport change. Exercise the curtain’s static fallback on engines without CSS path animation.

GitHub keeps failed snapshot comparisons for seven days.

## Access to Home Assistant

`npm run report` and the `pull`, `push` and `recover` settings commands need a Home Assistant address and a long-lived access token from your profile under **Security**. The token goes into the environment variable
`HA_TOKEN`, never into a file or a chat. The address goes into `config/local/home-assistant.json`, which git ignores, or
into `HA_URL`:

```json
{ "url": "http://homeassistant.local:8123" }
```

## Releases

Add the repository as a [Dashboard repository](setup.md#6-install) to install releases through the Marketplace.
A push to `main` runs CI. Publishing a release is a separate, public action that requires the owner's approval.
Household settings and private modules stay in Home Assistant.

Run `npm run release` without arguments to preview changes and version numbers. The following commands publish.

| Command | Use for | After 1.2.3 |
|---|---|---|
| `npm run release -- patch` | A fix | 1.2.4 |
| `npm run release -- minor` | A new feature | 1.3.0 |
| `npm run release -- major` | A change requiring action by existing homes | 2.0.0 |
| `npm run release -- test` | A prerelease from any branch | 1.3.0-test.1 |

A general release must still be at the tip of GitHub's `main` after testing. The checks include uncommitted languages,
blueprints, Marketplace metadata and workflows. Tests interrupted by a signal fail the run. The tool tags the exact
commit tested. GitHub validates the version, checks the tag against the tested checkout and repeats those checks
after fetching the tag just before publishing. Stable releases must still be at the tip of main. Prereleases can use another branch.

For a stable release, push first. The tool runs the [local checks](#tests) and waits for the full
[GitHub test workflow](../.github/workflows/test.yml) to pass on the same `main` commit.
The [release workflow](../.github/workflows/release.yml) builds `home-cards.js`, renders the example and townhouse
and publishes the release. A prerelease without a passing main workflow runs `npm test` on GitHub first.

**Release notes** appear beside the update in Home Assistant. Describe visible changes, new settings,
default behaviour and any steps before or after installation. Store the notes in an ignored file and pass it to the
release command, for example `npm run release -- minor test/out/notes.md`. Without a file, the tool uses commit subjects.

The cards of a release link to the guides as they were in it, and any other build to `main` (`CARDS_VERSION` in `tools/build.mts`). The snapshots have
`main` for both.

**Installation is separate.** Use **Settings → Updates** when the release appears, or refresh the Marketplace
through ha-mcp. Substitute the exact published tag for `<tag>`.

```
ha_manage_hacs(action="update_information", repository_id="einarhg/home-assistant-cards")
ha_manage_hacs(action="download", repository_id="einarhg/home-assistant-cards", version="<tag>")
```

- **Afterwards** open the dashboards in a browser: the address with the new version loads, the cards draw, the console has no
  new errors.
- **Pages that are open** load the new cards by themselves, once nobody has touched them for a minute. They wait while a
  dashboard, the settings or the levels of Movie night are being edited. Where the card files are listed in YAML, load the page by
  hand.
- **With a new setting,** install the version first and push the settings after: open pages with older cards then load the
  new ones at once.
- **To go back,** first take out of the settings what the older version doesn't know, such as a setting that is new in the version
  you leave. The cards take it for a mistake, and a browser without a copy from before then shows only that. Then install the
  older version the same way.
- **A test version** is offered to nobody who hasn't asked for test versions. Install it by its name, and the newest normal
  one when you are done. The Marketplace doesn't recognise a repository that has nothing but test versions.
- **When GitHub's tests fail,** there is no release, and the tag alone does nothing. The run's page says which test failed.
  Mend it and publish the next version. If only GitHub's machine was slow, **Re-run jobs** there makes the same version.

## The page in the Marketplace

Home Assistant's Marketplace shows [README.md](../README.md) as it was in the newest release, or in the version that the home has
installed. A change shows there with the next release, and in a home with the cards once it has that one. Its first lines and pictures are for people who decide whether to install the cards, so keep them short and without anything that
only matters in this repository. The Marketplace's own texts are elsewhere: the name is in `hacs.json`, and the line below it is the
description of the repository on GitHub.

After `npm run build`, run `npm run pictures` for the whole gallery or `npm run pictures -- design` for one image.
Regenerate affected images in the same commit as visual changes. [Scenes](../tools/picture-scenes.mts) supply the
fictional townhouse, weather, device states and album covers. [Layouts](../tools/picture-layout.mts) arrange those
screens. The cover shows Home Map on a wall tablet. The [title icon](../docs/pictures/mark.svg) is a separate SVG.

The photo frame uses [a generated landscape](../tools/fjord.webp) as its sample album. **Never use a real home's
data or photos.** Keep the image names in `docs/pictures/`, the layout keys and README links in sync.
