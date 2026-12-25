# Home cards

**Your floor plan as a live dashboard for Home Assistant.** See every lamp, room, robot and appliance where it is in your home, and
control it there. The cards work in any home: yours is described in settings, not in code.

[![Newest release](https://img.shields.io/github/v/release/einarhg/home-assistant-cards)](https://github.com/einarhg/home-assistant-cards/releases)
[![Tests](https://github.com/einarhg/home-assistant-cards/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/einarhg/home-assistant-cards/actions/workflows/test.yml)
[![MIT licence](https://img.shields.io/github/license/einarhg/home-assistant-cards)](LICENSE)

![The Home Map on a tablet and a phone: a floor plan with the light of its lamps, temperatures and devices, and music, weather, robots and buttons beside it](docs/pictures/home-map.webp)

## One plan for everything

| Lights | Climate |
|---|---|
| ![The Lights tab: each lamp glows on the plan, and the living room's lamps have a bar each](docs/pictures/lights.webp) | ![The Climate tab: rooms in the colour of their temperature, and the living room's last 24 hours](docs/pictures/climate.webp) |
| Tap a lamp to switch it, or drag across a room to dim it. The light on the plan follows. | Rooms have the colour of their temperature or humidity. Tap one for its thermostat and its last 24 hours. |

| Chores | Music and films |
|---|---|
| ![The Chores tab: the hall and the kitchen are picked for the robot, and the dishwasher has 48 minutes left](docs/pictures/chores.webp) | ![The music library over the plan, with the record player beside it](docs/pictures/music.webp) |
| Tap rooms to send a robot vacuum there. Washer, dryer and dishwasher say how long they have left. | Play from your library, move the music to another speaker, and dim the lights for a film. |

- **It says what matters.** Smoke, a leak, an open door or a finished wash is in one line at the top. What is offline or low on battery is one
  tap away.
- **It shows what you have.** One floor or several, two robots or none. What your home doesn't have isn't on the screen.
- **It works with any brand.** Basics for lights, thermostats, locks, blinds, robots, appliances and speakers, more for some brands, and a
  place on the plan for anything else, such as a mower or a camera. [What works with which device](docs/devices.md#what-works-today)
- **It speaks your language,** if that is [English or Icelandic](languages/README.md), in °C or °F. Others can be added.

## On every screen

The same map on phones, folding phones, tablets and computers. A small touch screen on a wall gets a card of its own.

![The Home Map on three phones, with Home, Lights and Climate](docs/pictures/phones.webp)

| Room panel | Overview |
|---|---|
| ![The room panel: a thermostat, the room's light, music and four buttons](docs/pictures/panel.webp) | ![The Overview: locks, appliances and people, thermostats, robots, music and rooms on one page](docs/pictures/overview.webp) |
| For a small touch screen in one room. | The home on one page, without a floor plan. |

## Set up your home

[![Open this repository in your Home Assistant's Marketplace](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=einarhg&repository=home-assistant-cards&category=plugin)

Installing gives you the cards. What is in your home, its rooms, devices, buttons and floor plan, goes into [one
document](config/README.md) inside your Home Assistant. It is made to be written by an LLM, and to be read and changed by you.

1. Give an LLM access to your Home Assistant through [ha-mcp](https://github.com/homeassistant-ai/ha-mcp).
2. Give it a picture of your home with one length you know, and this sentence:

   > Set up the cards from https://github.com/einarhg/home-assistant-cards in my Home Assistant. Follow docs/setup.md.

3. Answer [a few questions](docs/setup.md#the-questions). It draws your floor plan, and shows you what it will make before it makes it.

For a device that the cards don't know well yet, it offers to write [a module](docs/devices.md). [The guide](docs/setup.md) also works
without an LLM, and says which versions and browsers the cards need.

## Cards

All are in one file. [docs/cards.md](docs/cards.md) says what each does.

| Card | What it is | Lovelace type |
|---|---|---|
| Home Map | The floor plan, with tabs for Lights, Climate and Chores, and music and films beside it | `custom:floorplan-panel-card` |
| Overview | The home on one page | `custom:overview-panel-card` |
| Room panel | A small touch screen in one room | `custom:living-room-panel-card` |
| Lights | Every light, by room | `custom:lights-panel-card` |
| Robot vacuum | What it does, how it cleans, its dock and its map | `custom:vacuum-panel-card` |
| Heating by room | The last 24 hours of each room | `custom:heating-history-card` |
| Films | The lights for a film, and the player | `custom:movie-night-card` |
| Home health | What is offline, silent or low on battery | `custom:home-health-card` |
| Home settings | What is wrong with them, what could be added, an editor, and the cards' texts to correct | `custom:home-settings-card` |
| Small cards for any dashboard | Greeting, washer, climate, rooms, robot vacuum, music | `custom:fancy-hero-card`, `custom:fancy-washer-card`, `custom:fancy-climate-card`, `custom:fancy-rooms-card`, `custom:fancy-vacuum-card`, `custom:fancy-music-card` |

## Documentation

| For your home | |
|---|---|
| Set it up | [docs/setup.md](docs/setup.md), [docs/floor-plan.md](docs/floor-plan.md) |
| Change its settings | [config/README.md](config/README.md), [docs/settings.md](docs/settings.md) |
| Use the cards | [docs/cards.md](docs/cards.md) |
| Find out which devices work, and add support for others | [docs/devices.md](docs/devices.md) |
| Correct a text, or add a language | [languages/README.md](languages/README.md) |
| Add the helpers and automations that some cards need | [home-assistant/README.md](home-assistant/README.md) |

| For the code | |
|---|---|
| Try it, test it and release it | [docs/development.md](docs/development.md) |
| See how it is organised | [docs/architecture.md](docs/architecture.md) |
| Follow the rules for changes, for people and LLMs | [AGENTS.md](AGENTS.md) |
| Find out why it is built this way | [docs/any-home-plan.md](docs/any-home-plan.md) |

Something is wrong or missing? [Open an issue](https://github.com/einarhg/home-assistant-cards/issues). The home in the pictures is
[made up](config/townhouse/settings.json).

## Licence

[MIT](LICENSE)
