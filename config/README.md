# A home's settings

One settings document describes the home for every card. You can change it without rebuilding or reinstalling the cards.
Start with [setup](../docs/setup.md) for a new home or [pull the current settings](#changing-it) for an existing one.

[Field reference](../docs/settings.md) · [JSON Schema](settings.schema.json) · [Floor plan](../docs/floor-plan.md) · [Device support](../docs/devices.md)

## Where it lives

The dashboard at `/home-cards` stores the settings under `home_cards`. Its sibling `views` contains the
[Home settings card](../docs/cards.md#home-settings). Keep both. The dashboard is hidden from the sidebar
and included in Home Assistant backups.

- Signed-in users can read the settings. Only administrators can edit them. Keep credentials out of the document.
- Open cards follow changes to settings and areas. If the document is invalid or Home Assistant stops responding,
  the browser can show its last working copy with a notice. A new browser may have no copy.

## Example

This complete `home_cards` value works without a floor plan. It gives the study a desk lamp with its own switch,
leaves it on when you switch off the room and puts a reading scene on the study panel.
Use the [room tiles](../docs/cards.md#pages-and-small-cards) or a [room panel](../docs/cards.md#room-panel) to start.

```json
{
  "version": 2,
  "home": { "background_style": "subtle" },
  "rooms": {
    "study": {
      "name": "Study",
      "light": "light.study_ceiling",
      "more_lights": ["light.desk"],
      "lights_apart": ["light.desk"]
    }
  },
  "actions": [
    { "name": "Read", "run": "scene.reading", "show": ["room-panel"], "rooms": ["study"] }
  ]
}
```

- `version` is the settings format. Keep it at `2` for v3.3.0 of the cards.
- `study` is the room ID. Use it in the plan, device `room`, button `rooms` and room panel options.
  You can change the display name without changing those references.
- `light.desk` and `scene.reading` are Home Assistant entity IDs. Replace the example IDs with real entities.
  The cards don't create them. A device's `id` is a separate key used in card options and [collections](../docs/tabs.md#collections).
- In an existing home, merge only the fields you want. Preserve unrelated keys and list order.

## Changing it

| Method | Workflow |
|---|---|
| Home Assistant | Open **Home Map → heart → Settings** or `/home-cards`. Use the forms, drag items on the plan or open **Advanced → JSON editor**. Review and save the draft |
| LLM with ha-mcp | [Read, back up and patch](../docs/setup.md#changing-it-later) the dashboard with its current hash |
| Local checkout | Set up [CLI access](../docs/development.md#access-to-home-assistant) and follow the steps below |

1. Run `npm run settings -- pull` before editing an existing home. Preserve any unsaved local work first.
   For a new home, `npm run report -- --draft` creates initial settings from areas and devices.
2. Edit `config/local/`. [Inspect](#inspect-before-saving) the draft and run `npm run settings -- check local`.
   For layout changes also run `npm run plan -- local` and review the preview.
3. Review the diff, defaults and command targets with the owner. After approval, run `npm run settings -- push`.
   Read back the saved settings and verify the affected screens.

Pull and push always use `config/local/`. They show differences and back up the copy they replace.
`backups/base.json` records the last sync. A first push can create missing settings. If the live settings differ
from the base, preserve your edits, pull again and reapply them. To roll back, reapply the intended values from
a backup to a fresh pull and repeat the checks. The CLI and current cards support the optional
[settings lock](../home-assistant/README.md#coordinating-settings-saves). Direct API and raw dashboard edits bypass it.

## Folders

| Folder | What to look at |
|---|---|
| [studio](studio/settings.json) | One room, a button and a furnished plan, with no `devices` list |
| [example](example/settings.json) | A flat with examples of each device kind. Most tests start here |
| [townhouse](townhouse/settings.json) | Two floors, area bindings, [private modules](townhouse/modules/), collections, photos, Security and Energy |
| `local` | Your own home. Git ignores this folder. Keep private files and previews here |

A folder contains `settings.json`. Floor drawings (`<floor>.svg`) and `films.svg` become `artwork` in the saved document.
The floor ID `films` uses `floor.films.svg` to keep the menu separate. Reserved filenames such as `con` also get a `floor.` prefix.
[Private modules](../docs/devices.md#writing-a-private-module) in `modules/<id>.js` become strings in `modules`.
For [shared source](../docs/devices.md#many-modules-that-share-code), `check` and `push` build `modules/` from `source/`.

For `check`, `inspect` and `plan`, an explicit folder wins, then `CARDS_HOME`, then `local` if it has settings, then `example`.

## Inspect before saving

| Command | What it checks |
|---|---|
| `npm run settings -- inspect local` | Local draft, including private JavaScript syntax. Substitute `townhouse` for an example or `-` to read a complete document from standard input |
| `npm run report -- --candidate` | Local draft against live inventory, with changes if live settings exist. Requires [CLI access](../docs/development.md#access-to-home-assistant) |

Both return JSON. Neither installs the draft or runs the private modules. Review private code before activating it.

| Field | Meaning |
|---|---|
| `errors`, `warnings` | Each has a `path`, `message`, stable [`code`](../docs/settings.md#diagnostics) and suggested `fix` |
| `checks` | `passed`, `failed` or `unverified`. The last means a prerequisite was missing or the check did not run. Offline inspection cannot verify live entities |
| `changes`, `defaultChanges` | Changed paths and effects on implicit choices, such as a new main speaker after reordering |
| `defaults` | Derived choices such as the main room, speaker, film TV and tabs |
| `actions`, `controls` | Command targets, confirmations and adjustable controls |
| `blueprints` | Inputs for the [film blueprints](../home-assistant/README.md#films) |

For recovery, `npm run settings -- recover` backs up the unvalidated live document without replacing your working copy.
To start a [shared module workspace](../docs/devices.md#many-modules-that-share-code), run `npm run settings -- init`.
