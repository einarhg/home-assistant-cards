# Rules for changing this project

Keep household choices in settings. Share reusable code across homes. Keeping that true, and keeping the code in
good order through every change, matters more than being done quickly.
Start with the [project overview](README.md) and read the guides relevant to the change.

| You are about to | Read |
|---|---|
| Set up somebody's home | [docs/setup.md](docs/setup.md), [docs/floor-plan.md](docs/floor-plan.md) |
| Change code | [docs/architecture.md](docs/architecture.md): where code goes, what exists already |
| Do anything about a device, or meet one the cards don't know | [docs/devices.md](docs/devices.md) |
| Fill the tabs Security and Energy of a home, or build on them | [docs/tabs.md](docs/tabs.md) |
| Change settings, rooms or the floor plan | [config/README.md](config/README.md), [docs/settings.md](docs/settings.md) |
| Change what a card does | [docs/cards.md](docs/cards.md) |
| Put a text on the screen, or change one | [languages/README.md](languages/README.md) |
| Change Home health or Settings UI | [Menu checks](docs/menu-design.md), [Editor checks](docs/settings-design.md) |
| Test or release | [docs/development.md](docs/development.md) |
| Question why something is built this way | [docs/decisions.md](docs/decisions.md) |

## Household setup or project development

For household requests follow [the local workflow](docs/setup.md#customize-an-installed-home).
Finish in the household's settings whenever possible. A reusable improvement can be offered upstream separately.
The repository change, commit and push instructions apply to requested project development only.

## 1. Decide where it belongs

Separate each request into three parts.

- **Component** — shared behaviour in `src/`, named for its purpose.
- **Device module** — integration-specific states, codes, units and attributes.
- **Household settings** — rooms, entities, names, positions, levels and buttons. If a home needs custom code,
  use a [private module](docs/devices.md#private-or-a-pull-request) in its settings.

| Asked for | Component | Device module | Setting |
|---|---|---|---|
| "Add a button for the garage door" | Any script can be a button | – | Which script, its name and icon |
| "Tell me when the dishwasher is done" | A notice for a finished appliance | How this dishwasher says it is finished | Which dishwasher, in which room |
| "Dim the lava lamp during films" | A level for each group of lamps | – | The group and its level |
| "The robot says Stationworking" | – | What the word means | – |

- **Build the general version, then set up this home with it.** Say in one line what became general and what became a
  setting.
- **No code asks which home it is in.** Never test for a room, a name, a brand or an entity ID in a component. If a
  setting is missing, add it: optional, and existing homes look the same without it.
- **Don't build for needs nobody has.** A new setting needs two real values: the one asked for, and one another home
  would plausibly use. Otherwise keep it fixed.
- **If a request can't be met without breaking a rule here, say so,** and offer the version that keeps it. The owner
  decides.

## 2. Offer a module for a device the project doesn't know

When a home has a device or brand without support, say so and offer to build a module, without being asked. Say what
works now, what is missing and what you would build. [docs/devices.md](docs/devices.md) has the steps and an example.
Don't work around it in a card or the settings, and don't leave the device out silently.

Start [privately](docs/devices.md#private-or-a-pull-request) and offer a contribution separately. A private one
lives in the home's settings, never in this repository. Nothing about a home becomes public without its owner's yes.

## 3. Keep the structure

- **Imports go one way,** down the [layers](docs/architecture.md#folders-and-imports): core, home, ui, devices,
  features, cards. Two features, two kinds of device or two cards never import each other. The tests check it.
- **Settings are handed in.** A card has its home as `this.home`. Everything else gets what it needs from its caller. Only the
  language isn't: it is one for the whole page, and `say` knows it.
- **There may be none, one or several of everything:** rooms, floors, each kind of device. Loop, and try the townhouse.
- **Every fact and every piece of logic exists once.** Look for it before writing a helper. Shared code wins
  over a card's own near-copy, even when the card did something slightly differently. Tell the owner what changed, from
  the snapshot diff.
- **One name for each thing,** the same in the settings, the code and the docs. It says what the thing is for, not which
  room, brand or home it was first made for.
- **One job for each file.** When a file passes about 400 lines, or describing it takes an "and", split it before you
  add to it.
- **Keep structural exceptions at zero.** Fix violations at their source. Never add a waiver or build on a violation.
- **Moving and changing are separate commits.** Moving or renaming code leaves every snapshot as it was.
- **Take out what you replace,** in the same change: the old setting, branch, style, test and text.
- **Keep element names (`custom:<tag>`) and the names of settings.** Every home's dashboards and settings refer to them.
  A setting that must change needs a way over for homes that have it.

## 4. Finish the change

A change is done when all of this is true:

- It sits where [rule 1](#1-decide-where-it-belongs) puts it, and the owner knows what became general.
- Without the device or setting, its part of the screen is hidden and everything else works.
- `npm test` passes, and there is a test for what is new.
- Follow the [test logging](docs/development.md#tests) and [snapshot review](docs/development.md#review-snapshots) steps.
  Review every changed snapshot before running `npm run test:update`.
- The docs say what is true now, in the same commit:

| You changed | Update |
|---|---|
| A setting | `src/home/settings.ts`, what it is called on the page of the settings (`src/features/setup/fields/`), `npm run reference`, an example home in `config/`, `test/unit/settings.test.mts` |
| What a card shows or does | A scenario in `test/fixtures/`, [docs/cards.md](docs/cards.md), and [the pictures](docs/development.md#the-page-in-the-marketplace) if it is on one |
| A text | [Every file in languages/](languages/README.md#for-whoever-changes-the-code) |
| Support for a device or brand | Its recorded states in a test, the table in [docs/devices.md](docs/devices.md) |
| Where code lives, or a known exception | [docs/architecture.md](docs/architecture.md) |
| What the cards need in Home Assistant: a helper, script or automation | [home-assistant/](home-assistant/README.md) |
| How a home is set up | [docs/setup.md](docs/setup.md) |

Each fact has one place in the docs too. Link to it instead of repeating it.

## 5. Keep the home private

The repository is public.

- Nothing from `config/local/`, from the live Home Assistant or from a conversation about the home goes into it: not in
  code, comments, tests, docs or commit messages.
- No tokens or passwords in cards, the repository or fixtures. Fixtures use made-up device IDs and names, a city's
  coordinates (Reykjavik, lat 64.1, lon -21.9), fake picture tokens (`?token=test`) and local image paths, never
  addresses on a home network.

## 6. Commit, release, and touch Home Assistant

- Work in this clone, on `main` unless told otherwise. Commit and push to GitHub. Without the right to push there,
  make [a pull request](docs/devices.md#making-a-pull-request). End commit messages with the `Co-Authored-By` line your
  tool asks for. Other sessions may be working in the same clone, so add only your own files.
- A home gets the cards as [releases](docs/development.md#releases), from Home Assistant's Marketplace. Nothing goes out on a
  push. Never copy a file into Home Assistant's folders, or edit one there.
- `npm run release -- …` publishes a version for every home. Only when the owner asks for it. Alone, `npm run release`
  only says what is new. Homes read [the notes you write](docs/development.md#releases) about an update, or else the first line
  of each commit.
- After installing a version, check the dashboard in a browser: the script with the new version in its address loads, the
  card draws, and the console has no new errors.
- Change dashboards, settings and resources through Home Assistant's API, never by editing `.storage`. Keep a copy of a
  dashboard's configuration before you change it. `npm run settings -- push` keeps one of the settings.
- No screenshot comparisons. The snapshot tests are the check.
