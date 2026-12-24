# Home Assistant dashboards for any home

Your floor plan as a live dashboard, and cards for everything around it: lights, heating, robot vacuums, appliances,
music, films, locks and warnings. Any other device, such as a mower or a camera, has its place on the plan too.

The cards speak [English and Icelandic](languages/README.md), and are the same for every home. Yours is described in
[one document](config/README.md) inside your Home Assistant: rooms, devices, buttons and the floor plan. It is made to be
written by an LLM that can see your home through [ha-mcp](https://github.com/homeassistant-ai/ha-mcp), and to be read and
changed by you.

## Set up your home

Give an LLM access to your Home Assistant through ha-mcp, a picture of your home with one length you know, and this
sentence:

> Set up the cards from https://github.com/einarhg/home-assistant-cards in my Home Assistant. Follow docs/setup.md.

It looks at what you have, asks [a few questions](docs/setup.md#the-questions), draws your floor plan, and shows you
what it will make before it makes it. For a device that the cards don't know well yet, it offers to write [a
module](docs/devices.md). [docs/setup.md](docs/setup.md) also works without an LLM.

## Cards

| Card | Lovelace type |
|---|---|
| Home Map: the floor plan with tabs for Lights, Climate and Chores, and music and films beside it | `custom:floorplan-panel-card` |
| Overview: the home on one page | `custom:overview-panel-card` |
| Room panel: a small touch screen in one room | `custom:living-room-panel-card` |
| Lights, robot vacuum | `custom:lights-panel-card`, `custom:vacuum-panel-card` |
| Heating by room, films | `custom:heating-history-card`, `custom:movie-night-card` |
| Home health: what is offline, silent or low on battery | `custom:home-health-card` |
| Home settings: what is wrong with them, what could be added, an editor, and the cards' texts to correct | `custom:home-settings-card` |
| Small cards for any dashboard | `custom:fancy-hero-card`, `custom:fancy-washer-card`, `custom:fancy-climate-card`, `custom:fancy-rooms-card`, `custom:fancy-vacuum-card`, `custom:fancy-music-card` |

All are in one file. [docs/cards.md](docs/cards.md) says what each does.

## Try it

With Node.js 24:

```sh
npm ci
npx playwright install chromium
npm test
npm run plan -- townhouse
```

The last one draws an example home into `config/townhouse/preview/`.

## Documentation

| To find out | Read |
|---|---|
| How to set up a home | [docs/setup.md](docs/setup.md), [docs/floor-plan.md](docs/floor-plan.md) |
| What a home's settings are, and how to change them | [config/README.md](config/README.md), [docs/settings.md](docs/settings.md) |
| Which devices work, and how to add support for others | [docs/devices.md](docs/devices.md) |
| What each card does | [docs/cards.md](docs/cards.md) |
| Which languages the cards speak, how to correct a text or add a language | [languages/README.md](languages/README.md) |
| Which helpers and automations it needs | [home-assistant/README.md](home-assistant/README.md) |
| How to test and release | [docs/development.md](docs/development.md) |
| How the code is organised | [docs/architecture.md](docs/architecture.md) |
| The rules for changes, for people and LLMs | [AGENTS.md](AGENTS.md) |
| Why it is built this way | [docs/any-home-plan.md](docs/any-home-plan.md) |

## Licence

[MIT](LICENSE)
