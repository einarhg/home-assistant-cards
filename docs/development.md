# Testing and deploying

The rules for changes are in [AGENTS.md](../AGENTS.md). How the code is organised is in
[architecture.md](architecture.md).

| Command | What it does |
|---|---|
| `npm test` | Everything below under [Tests](#tests) |
| `npm run build` | Makes `dist/home-cards.js` |
| `npm run settings -- check`, `pull`, `push` | [The home's settings](../config/README.md#changing-it) |
| `npm run report` | How the settings fit Home Assistant, and which devices could do more. `-- --draft` makes first settings |
| `npm run plan` | Checks the floor plan, says how big each room is, and draws it. [More](floor-plan.md) |
| `npm run reference` | Makes [settings.md](settings.md) and the JSON Schema from the rules |
| `npm run deploy` | [Deploys](#deployment) into one home, over its network |
| `npm run release` | Says what is new since the last [release](#releases). With `-- patch`, `minor`, `major` or `test` it publishes one |

The tools work on the home in `config/local/`. `CARDS_HOME=townhouse` picks another folder.

## Tests

Run `npm test` before pushing. What doesn't depend on each other runs side by side, in about 40 seconds:

- the types, of the browser's code and the tools,
- the unit tests, with the structure of the code and the reference of the settings (`node --test
  "test/unit/*.test.mts"`),
- every scenario's HTML and what each tap does, compared with the snapshots (`node test/run.mts overview-panel` for one
  card),
- the behaviour checks (`npm run test:behavior`),
- every card with each home in `config/`, your own and its private modules included: with its states, with nothing in Home Assistant, and after
  the settings changed from another home (`node test/homes.mts studio`).

[Fixtures](../test/fixtures/) define scenarios: a home, its states, and what to tap first. Most start from
`config/example` and [its states](../test/states.mts). `home` changes its settings, and `base: 'townhouse'` takes the
other home. The [runner](../test/run.mts) records HTML, service calls, notifications and what changes after taps. Read
**every** changed snapshot before you accept it: `npm run test:update`, then `git diff`. When you retire a scenario,
remove its snapshot and adjust the [smallest number of scenarios](../test/coverage.mts).

Tests send nothing to Home Assistant. GitHub runs them on pull requests and on pushes to `main`, says on the run's
page which test failed, and keeps the output of failed comparisons for seven days.

## Access to Home Assistant

The tools need its address and a long-lived access token (in Home Assistant: your profile, Security). The token goes
into the environment variable `HA_TOKEN`, never into a file. The address goes into `config/local/deploy.json`, which git
ignores, or into `HA_URL`:

```json
{ "url": "http://homeassistant.local:8123", "www": "/mnt/ha/www/cards" }
```

`www` is only for deploying: the folder `cards` in Home Assistant's `www` folder, as this computer sees it, for example
through the Samba app. `HA_WWW` wins over it.

## Deployment

Deploying is always done by hand. Nothing goes out on a push.

`npm run deploy` checks Git, runs all tests, copies the file into `www/cards`, checks that it is served, and gives the
dashboard resource its new address. The first time it adds the resource. `-- --dry-run` only says what would
change. It refuses anything but GitHub's `main`: commit and push first. `-- --force` skips only that check.

Settings aren't part of it, and neither are [private modules](devices.md#writing-a-private-module), which are in them. They
go with [`npm run settings -- push`](../config/README.md#changing-it).

- If Home Assistant had no `www` folder, make it, restart Home Assistant once, and deploy again.
- Keep `www/cards` for this project alone, and never edit files there.
- Afterwards open the dashboards in a browser: the new `?v=` address loads, the cards draw, the console has no new
  errors.
- Pages that are open load the new cards by themselves, once nobody has touched them for a minute. They wait while a
  dashboard or the settings are being edited. Where the card files are listed in YAML, load the page by hand.
- With a new setting, deploy first and push the settings after: open pages with older cards then load the new ones at once.
- If a deployment stops midway, run it again: it repairs what is incomplete. To go back, revert the commit, push and
  deploy.

## Releases

Home Assistant's Marketplace installs releases, when this repository is added as a custom one of the type Dashboard. It
needs no connection to Home Assistant's folders. Install in one way only: twice doesn't work.

**A release is public, and only the owner decides on it.** Every home that has the cards is offered it.

`npm run release` says what is new since the last one, and publishes nothing. To publish:

| | For | After 1.2.3 |
|---|---|---|
| `npm run release -- patch` | A mistake is mended | 1.2.4 |
| `npm run release -- minor` | Something is new | 1.3.0 |
| `npm run release -- major` | Homes have to change something, such as their settings | 2.0.0 |
| `npm run release -- test` | Trying something out, from any branch | 1.3.0-test.1 |

It refuses anything but GitHub's `main`, except for a test. It runs all tests and pushes a tag that says what is new: the
first line of every commit, so write those for the people who read them. GitHub tests it once more, makes the release with
`home-cards.js`, and the command says when it is there.

**To install it:** Home Assistant offers it under **Settings → Updates**, within two days. At once, through ha-mcp:

```
ha_manage_hacs(action="update_information", repository_id="einarhg/home-assistant-cards")
ha_manage_hacs(action="download", repository_id="einarhg/home-assistant-cards", version="v1.3.0")
```

- **To go back,** install an older version the same way.
- **A test version** is offered to nobody who hasn't asked for test versions. Install it by its name, and the newest normal
  one when you are done. The Marketplace doesn't recognise a repository that has nothing but test versions.
- **When GitHub's tests fail,** there is no release, and the tag alone does nothing. The run's page says which test failed.
  Mend it and publish the next version. If only GitHub's machine was slow, **Re-run jobs** there makes the same version.
- Pages that are open load the new cards by themselves, as after a deployment.
