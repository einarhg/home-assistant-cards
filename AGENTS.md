# Rules for changing this project

These cards work in any home. What is special about one home is a setting, never code. Keeping that true,
and keeping the code in good order through every change, matters more than being done quickly.

[README.md](README.md) says what the project is. Read what fits the work before you start:

| You are about to | Read |
|---|---|
| Set up somebody's home | [docs/setup.md](docs/setup.md), [docs/floor-plan.md](docs/floor-plan.md) |
| Change code | [docs/architecture.md](docs/architecture.md): where code goes, what exists already |
| Do anything about a device, or meet one the cards don't know | [docs/devices.md](docs/devices.md) |
| Fill the tabs Security and Energy of a home, or build on them | [docs/tabs.md](docs/tabs.md) |
| Change settings, rooms or the floor plan | [config/README.md](config/README.md), [docs/settings.md](docs/settings.md) |
| Change what a card does | [docs/cards.md](docs/cards.md) |
| Put a text on the screen, or change one | [languages/README.md](languages/README.md) |
| Test or release | [docs/development.md](docs/development.md) |
| Question why something is built this way | [docs/decisions.md](docs/decisions.md) |

## Household setup or project development

For household requests follow [the local workflow](docs/setup.md#customize-an-installed-home).
Finish in the household's settings whenever possible. A reusable improvement can be offered upstream separately.
The repository change, commit and push instructions apply to requested project development only.

## 1. Decide where it belongs

Before writing anything, ask these in order. The first yes decides.

1. **Would it make sense in a home with other rooms and other brands?** Then it is a *component*: general code in
   `src/`, named after what it does. Whatever differs between homes is a setting.
2. **Is it how one brand or integration behaves?** Status words, program codes, units, odd attributes. Then it belongs
   in that brand's *device module*.
3. **Is it only true in this home?** Rooms, names, entity IDs, positions, levels, which buttons there are. Then it is a
   *setting* of that home. Never in code, comments, tests or docs. If only code can say it, it is a [private
   module](docs/devices.md#private-or-a-pull-request), which is in the settings too.

Most requests are a mix. Take them apart:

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
- **The [known exceptions](docs/architecture.md#known-exceptions) only get fewer.** Never add one, and don't build on
  one. If your change touches one, fix it first. If that is far bigger than the request, leave it as it is and tell the
  owner.
- **Moving and changing are separate commits.** Moving or renaming code leaves every snapshot as it was.
- **Take out what you replace,** in the same change: the old setting, branch, style, test and text.
- **Keep element names (`custom:<tag>`) and the names of settings.** Every home's dashboards and settings refer to them.
  A setting that must change needs a way over for homes that have it.

## 4. Finish the change

A change is done when all of this is true:

- It sits where [rule 1](#1-decide-where-it-belongs) puts it, and the owner knows what became general.
- Without the device or setting, its part of the screen is hidden and everything else works.
- `npm test` passes, and there is a test for what is new.
- Keep each test run's full stdout and stderr in a log under `test/out/`. Check the test command's exit status and
  read only the summary and the log excerpts needed to diagnose failures. Keep the full log on disk.
- Before `npm run test:update`, list the changed snapshots and review every one. Compare each `.new` candidate with
  its baseline using `git diff --no-index`, or use `git diff -- <path>` for changes already in tracked snapshots.
  Read the diffs one file or a few files at a time and check that every change is intended.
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
