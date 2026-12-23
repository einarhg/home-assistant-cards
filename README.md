# Home Assistant custom cards

Dashboards for a home in Home Assistant. The Home Map is the screen for a computer, a wall tablet or a phone: your floor
plan, with tabs for Lights, Climate, Media and Chores. The room panel is for a small landscape touch screen in the room
itself, without tabs. Five dashboard panels and eight standalone cards share one description of your home, its *profile*:
rooms, devices and floor plan.

The cards are general and the profile holds everything that is special about one home. That isn't true everywhere yet:
[known exceptions](docs/architecture.md#known-exceptions) lists where it isn't, and the
[plan](docs/any-home-plan.md) how to get there.

## Quick start

Use Node.js 24. From the repository root, install dependencies and test the fictional example.

```sh
npm ci
npx playwright install chromium
npm test
```

[Create your home profile](config/README.md), then run `npm test` again to build your cards
in `dist/`. Tests send no commands to Home Assistant.

**Privacy.** Home Assistant serves files in `www/` without asking for a login. The built cards contain entity IDs and
your floor plan. Keep secrets out of profiles.

## First installation

1. Copy `dist/chunks/` and the six `dist/*.js` files into a `www/cards/` folder that holds nothing else.
2. Register each entry in `dist/versions.json` as a JavaScript module in Home Assistant.
   Use the full address including `?v=`. The modules load the shared chunks by themselves.
3. Add cards to your dashboard by type. For example, use `type: custom:floorplan-panel-card`
   for the map.

For updates, use [`npm run deploy`](docs/development.md#deployment).

## Cards

| Card | Module | Lovelace type |
|---|---|---|
| Home Map | `floorplan-panel.js` | `custom:floorplan-panel-card` |
| Overview | `overview-panel.js` | `custom:overview-panel-card` |
| Home health | `overview-panel.js` | `custom:home-health-card` |
| Room panel | `living-room-panel.js` | `custom:living-room-panel-card` |
| Lights | `lights-panel.js` | `custom:lights-panel-card` |
| Vacuum | `vacuum-panel.js` | `custom:vacuum-panel-card` |
| Fancy cards | `fancy-cards.js` | `custom:fancy-hero-card`, `custom:fancy-washer-card`, `custom:fancy-climate-card`, `custom:fancy-rooms-card`, `custom:fancy-vacuum-card`, `custom:fancy-music-card` |
| Heating by room and Movie night | `fancy-cards.js` | `custom:heating-history-card`, `custom:movie-night-card` |

## Documentation

| To find out | Read |
|---|---|
| What each card does, and its settings | [docs/cards.md](docs/cards.md) |
| How to describe your home | [config/README.md](config/README.md) |
| Which devices work, and what to do about others | [docs/devices.md](docs/devices.md) |
| How to test and deploy | [docs/development.md](docs/development.md) |
| How the code is organised, and what is out of place | [docs/architecture.md](docs/architecture.md) |
| The rules for changes, for people and LLMs | [AGENTS.md](AGENTS.md) |
| The plan for "any home, set up by an LLM" | [docs/any-home-plan.md](docs/any-home-plan.md) |

## Licence

[MIT](LICENSE)
