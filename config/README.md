# A home's settings

Everything the cards know about one home is one document. It lives in that home's Home Assistant, and the cards are the
same files for everybody.

**What belongs in it:** what is only true in this home. What a brand's status words mean belongs in the code, because it
is the same in every home with that device. See [the rule](../AGENTS.md#1-decide-where-it-belongs).

| | |
|---|---|
| Every field | [docs/settings.md](../docs/settings.md), and [a JSON Schema](settings.schema.json) for editors |
| Set up a new home | [docs/setup.md](../docs/setup.md) |
| Draw a floor plan | [docs/floor-plan.md](../docs/floor-plan.md) |

## Where it lives

In the configuration of the dashboard `/home-cards`, which isn't in the sidebar, under the key `home_cards`. Beside it,
`views` holds the page that people see there: what is wrong, how the settings fit Home Assistant, an editor, and the cards'
texts to correct.

- Everybody who can log in can read it: the cards need it. Only administrators can change it. Nobody can open it
  without logging in. Don't put passwords or tokens in it.
- Open dashboards follow a change at once, also of an area's name or sensors. With a mistake in the settings they go on with
  the ones before, and say where the mistake is. So does a page that is opened then, or while Home Assistant doesn't answer,
  from the copy that its browser kept. A browser that has none from before shows only the mistake.
- Home Assistant's own dashboard editor works too: **Edit → Raw configuration editor**.
- It is part of Home Assistant's backups.

## Changing it

| Who | How |
|---|---|
| An LLM | One value at a time through ha-mcp: [an example](../docs/setup.md#changing-it-later) |
| A person | **Settings** behind [the heart](../docs/cards.md#the-heart) of the Home Map, or the page `/home-cards`. There is [a form for every setting](../docs/cards.md#home-settings), and the floor plan to drag things on. It checks while you type and doesn't save a mistake. [Its page of texts](../languages/README.md) changes `texts` |
| Somebody with this repository | `npm run settings -- pull`, edit `config/local/`, `npm run settings -- check`, `npm run settings -- push` |

Pull and push always use `config/local/`, regardless of `CARDS_HOME`. Both show differences and keep backups there.
They remember the last synchronized settings in `backups/base.json`. A first push can create missing settings.
For an existing installation, pull before editing. If the dashboard has changed, push stops. Keep a copy of your
edits, pull and reapply them. Push honours the [server lock](../home-assistant/README.md#coordinating-settings-saves) when configured. Pull checks the settings and stages the files together before replacing them.

## Folders

| Folder | Home |
|---|---|
| [example](example/) | A flat with a device of every kind, each with its module. Most tests use it |
| [townhouse](townhouse/) | Two floors, areas from Home Assistant, two of most things, [devices without a kind](../docs/devices.md#any-other-device), [private modules](../docs/devices.md#writing-a-private-module), and [Security and Energy](../docs/tabs.md) filled. It says "Housework" for Chores. In the tests it has °F and a 12-hour clock |
| [studio](studio/) | One room and no devices: proof that everything else is optional |
| `local` | Your own home. Git ignores it |

A folder has `settings.json`. Drawings are files beside it, `<floor>.svg` and `films.svg`, and become `artwork` in the
settings. The floor ID `films` uses `floor.films.svg` to keep the menu separate. Reserved filenames such as `con` also
get a `floor.` prefix. [Private modules](../docs/devices.md#writing-a-private-module) live in `modules/<id>.js` and become `modules`.
A home with many of them [writes them in `source/`](../docs/devices.md#many-modules-that-share-code), and `check` and `push` make `modules/` from it.
`config/local/` can also hold [`home-assistant.json`](../docs/development.md#access-to-home-assistant) and pictures of the home for
the floor plan.

The tools use `config/local/` when it is there, else the example. `CARDS_HOME=townhouse` picks another folder.

## Inspect before saving

- `npm run settings -- inspect townhouse` checks a named folder. Use `local` for your draft or `-` for a complete document on standard input.
- `npm run report -- --candidate` checks the local draft against live inventory and lists changed paths. It writes nothing.
- `npm run settings -- init` starts a folder for [many private modules](../docs/devices.md#many-modules-that-share-code).
- `npm run settings -- recover` saves the unvalidated live document in the local backups folder without replacing the working copy.

The answer is JSON:

| Field | Says |
|---|---|
| `errors`, `warnings` | Each with its `path`, a `message`, a `code` that is the same in every language and version, and a `fix`. [All codes](../docs/settings.md#diagnostics) |
| `checks` | For each check `passed`, `failed` or `unverified`: nobody looked, because it needs Home Assistant or an earlier check failed |
| `changes`, `defaultChanges` | With `--candidate`: what is different from the live settings, and what becomes another one without being set, such as the main speaker after a new order |
| `defaults` | What the settings leave open and the cards decide: the main room, the main speaker, the TV for films, the tabs |
| `actions`, `controls` | What the buttons start and what can be set |
| `blueprints` | What to fill into [the blueprints for films](../home-assistant/README.md#films) |

An offline check cannot verify live entities. The local inspector parses JavaScript without running it. Review private code before activating it.
