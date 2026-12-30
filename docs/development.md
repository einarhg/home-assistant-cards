# Testing and releasing

The rules for changes are in [AGENTS.md](../AGENTS.md). How the code is organised is in
[architecture.md](architecture.md).

## Try it

With Node.js 24:

```sh
npm ci
npx playwright install chromium
npm test
npm run plan -- townhouse
```

The last one draws an example home into `config/townhouse/preview/`.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Type checks, build, unit tests, Chromium and home checks under [Tests](#tests) |
| `npm run test:accessibility` | [Accessibility checks and offline test page](#accessibility-on-a-device) |
| `npm run test:performance` | [Climate history and wall panel measurements](#performance) |
| `npm run build` | Makes `dist/home-cards.js` |
| `npm run settings -- check`, `pull`, `push` | [The home's settings](../config/README.md#changing-it) |
| `npm run report` | How the settings fit Home Assistant, and which devices could do more. `-- --draft` makes first settings |
| `npm run plan` | Checks the floor plan, says how big each room is, and draws it. [More](floor-plan.md) |
| `npm run reference` | Makes [settings.md](settings.md) and the JSON Schema from the rules |
| `npm run pictures` | Draws the [pictures in README.md](#the-page-in-the-marketplace), after `npm run build` |
| `npm run release` | Says what is new since the last [release](#releases). With `-- patch`, `minor`, `major` or `test` it publishes one |

The tools work on the home in `config/local/`. `CARDS_HOME=townhouse` picks another folder.

## Accessibility on a device

`npm run test:accessibility` builds [an offline page](../test/accessibility.mts) at `test/out/accessibility.html`.
It checks Chromium's accessibility tree for the name, role and current slider value, 320 CSS pixel reflow, 4×
visual zoom and one command per emulated tap and key press. The room form also has keyboard and reflow checks
in the browser suite. Browser emulation cannot confirm how a screen reader speaks or how a device handles gestures.

Open the generated file locally on the device under test. It uses fictional lights and square icon placeholders.
It blocks network connections and logs commands above the panel without changing any real or simulated lights.

1. At 400% desktop zoom from 1280 CSS pixels, check that the room list fits without horizontal scrolling.
   Tab through the controls. Focus must be visible. Arrow Left on the Kitchen slider should log one command at 98%.
2. With VoiceOver, NVDA or TalkBack, navigate by control. Check for “Kitchen lights off” as a button and
   “Kitchen brightness” as a slider at 100. Activate the button and listen for one announcement from the output.
3. With the reader off on a touch device, reload, tap the same button and check for one touch command.
   Swipe vertically through the rooms. Scrolling must leave the command count unchanged. Repeat in landscape.
4. Record device, OS, browser, reader, zoom, input method and any missed or duplicate announcements or actions.

## Performance

Run `npm run test:performance` separately with Chromium installed. It measures the climate model with twelve
thermostats and twelve temperature sensors, five-minute readings and 1 ms simulated transport. A cold month adds
175 queries to the day's two (174 sample times and one statistics request). A return within the hour adds none.
The test checks counts and concurrency. Times include generating the replies and vary by machine.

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

What a hot tub is doing is worked out twice, by the cards and by an automation. Both have to give the answers in
`test/fixtures/heater-phases.json`: a unit test asks the cards, and this one the automation. Change a rule in both, and add a case.

## Tests

Set `CARDS_TEST_LOCAL=1` explicitly to include a private home in module and browser checks. Review the code first.
These checks can execute the module in Node as well as in a browser. By default the examples provide the coverage.
Stable tags require a successful full main workflow for the same commit.

Run `npm test` before pushing. The build, type checks and unit tests run together. The interaction and snapshot
suite runs next, with the language and home checks in a separate batch so they cannot delay taps and holds.
The command includes

- the types, of the browser's code and the tools,
- the unit tests, with the structure of the code and the reference of the settings (`node --test
  "test/unit/*.test.mts"`),
- every scenario's HTML and what each tap does, compared with the snapshots (`node test/run.mts lights-panel` for one
  card),
- the behaviour checks (`npm run test:behavior`),
- every scenario in each language of the cards, and in a made-up one: every text is translated, and fits where the English does (`node
  test/languages.mts lights-panel`). How a text is worded never matters to a test,
- every scenario with awkward names and texts, such as `Kid's "den" & <attic>`: each shows as it is and becomes no HTML (`node test/names.mts
  lights-panel`),
- every card with each home in `config/`, your own and its private modules included: with its states, with nothing in Home Assistant, and after
  the settings changed from another home (`node test/homes.mts studio`).

[Fixtures](../test/fixtures/) define scenarios: a home, its states, and what to tap first. Most start from
`config/example` and [its states](../test/states.mts). `home` changes its settings, and `base: 'townhouse'` takes the
other home. They are in English. The [runner](../test/run.mts) records HTML, however its template is written: without
comments, and with the attributes of each element in one order. And for every tap its service calls, notifications and
[the elements that it changed](../test/changes.ts): how many went and came, and the first of them. Its pages ask for less
movement, so that nothing is recorded halfway: what moves has behaviour checks. In those, the weather behind the plan is painted but hidden, unless a
check has `moves`: a browser without a graphics card would be busy with nothing else. Read **every** changed snapshot before you
accept it: `npm run test:update`, then `git diff`. When you retire a scenario, remove its snapshot and adjust the [smallest
number of scenarios](../test/coverage.mts).

`npm run test:behavior -- --webkit` does the behaviour checks in Safari's engine, the one on iPhones and iPads. Do it when
you change how a card is laid out or takes a touch. It needs `npx playwright install webkit` once. A test can't drag with a
finger there, so those that do are skipped. Don't go by Playwright's `tap()` in it: unlike an iPhone, it sends no click to a
card that listens on its shadow root.

`npm run test:behavior -- --firefox` does them in the Firefox installed on your computer, in an empty profile. Do it when you change
a style that depends on something else on the page (`:has`), or glass: Firefox gets no blur, so what lies over text has to be solid
there. Checks that drag with a finger or ask for less movement are skipped in Firefox.

[GitHub Actions](../.github/workflows/test.yml) runs the two engines independently on pushes to main and on pull
requests. For the same Firefox build locally use `npx playwright install firefox` and
`npm run test:behavior -- --firefox --bundled`. Chromium owns the snapshots and runs the full `npm test` suite,
then the [accessibility](#accessibility-on-a-device) and [performance](#performance) checks. The isolated
[Core test](#home-assistant-core) runs separately on Linux.

All of this runs in the newest browsers. Before you use CSS that is newer than what [the guide promises](setup.md), change the promise
or find another way: no test notices.

Aim pointer checks at the center of a step. Test how boundary values round in the unit suite. For keyboard activation of a native button,
use `enterOnButton`. Firefox runs one page at a time because a competing tab can take focus between key
down and activation or interrupt a pointer drag. Use `inNoTime` to hold the clock still when measuring a
short-lived message across a viewport change. Exercise the curtain’s static fallback on engines without CSS path animation.

Tests send nothing to Home Assistant. GitHub runs them on pull requests and on pushes to `main`, says on the run's
page which test failed, and keeps the output of failed comparisons for seven days.

## Access to Home Assistant

`npm run report`, and `pull` and `push` of `npm run settings`, need its address and a long-lived access token (in Home
Assistant: your profile, Security). Everything else works without. The token goes into the environment variable
`HA_TOKEN`, never into a file or a chat. The address goes into `config/local/home-assistant.json`, which git ignores, or
into `HA_URL`:

```json
{ "url": "http://homeassistant.local:8123" }
```

## Releases

Home Assistant's Marketplace installs releases, when this repository is added as a custom one of the type Dashboard. It is
the only way in, and nobody needs a connection to Home Assistant's folders. Nothing goes out on a push.

[Settings](../config/README.md#changing-it) and the [private modules](devices.md#writing-a-private-module) in them aren't
part of a release. They are in each Home Assistant.

**A release is public, and only the owner decides on it.** Every home that has the cards is offered it.

`npm run release` says what is new since the last one, and publishes nothing. To publish:

| | For | After 1.2.3 |
|---|---|---|
| `npm run release -- patch` | A mistake is mended | 1.2.4 |
| `npm run release -- minor` | Something is new | 1.3.0 |
| `npm run release -- major` | Homes have to change something, such as their settings | 2.0.0 |
| `npm run release -- test` | Trying something out, from any branch | 1.3.0-test.1 |

A general release must still be at the tip of GitHub's `main` after testing. The checks include uncommitted languages,
blueprints, Marketplace metadata and workflows. Tests interrupted by a signal fail the run. The tool tags the exact
commit tested, and GitHub checks the tip again before publishing. Prereleases can use another branch.

The tests run here, with your own home among them, while the command waits until [GitHub's](../.github/workflows/test.yml) have
passed for the same commit, in Firefox and Safari's engine too. So push first, and the wait is shorter. Then
[GitHub](../.github/workflows/release.yml) builds `home-cards.js`, draws every card with it, and makes the release, and the command says
when it is there. A commit that hasn't passed on `main`, such as a prerelease of a branch, gets the full `npm test` there instead.

**What is new** is read by people who live with the cards, in Home Assistant beside the update. For a version with something
new, write it for them: what they see, the settings for it, what changes by itself, and what to do before or after installing.
Leave out what only matters in this repository. Put it into a file in `test/out/`, which Git ignores, and name the file:
`npm run release -- minor test/out/notes.md`. Without a file it is the first line of every commit, so write those for the same
people.

The cards of a release link to the guides as they were in it, and any other build to `main` (`CARDS_VERSION` in `tools/build.mts`). The snapshots have
`main` for both.

**To install it:** Home Assistant offers it under **Settings → Updates**, within two days. At once, through ha-mcp:

```
ha_manage_hacs(action="update_information", repository_id="einarhg/home-assistant-cards")
ha_manage_hacs(action="download", repository_id="einarhg/home-assistant-cards", version="v1.3.0")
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

The pictures are in `docs/pictures/`. `npm run pictures` draws them from the cards as they are, `-- lights` only one. When a card looks
different, draw them again in the same commit. [tools/picture-scenes.mts](../tools/picture-scenes.mts) says what is on them: the townhouse,
each time in other weather, with made-up states, songs and covers. **Never take one of a real home.**
