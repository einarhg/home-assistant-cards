# Home cards

**Your floor plan as a live dashboard for Home Assistant.** See every lamp, room, robot and appliance where it is in your home, and
control it there. The cards work in any home: yours is described in settings, not in code.

[![Newest release](https://img.shields.io/github/v/release/einarhg/home-assistant-cards)](https://github.com/einarhg/home-assistant-cards/releases)
[![Tests](https://github.com/einarhg/home-assistant-cards/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/einarhg/home-assistant-cards/actions/workflows/test.yml)
[![AGPL-3.0 licence](https://img.shields.io/github/license/einarhg/home-assistant-cards)](LICENSE)

![The Home Map on a tablet on a sunny morning and on a phone on a clear night: a floor plan with the light of the sun or of its lamps, temperatures and devices, and music, weather and buttons beside it](docs/pictures/home-map.webp)

## One plan for everything

| Lights | Climate |
|---|---|
| ![The Lights tab on a rainy evening: each lamp glows on the plan, and the living room's lamps have a bar each](docs/pictures/lights.webp) | ![The Climate tab while it snows: rooms in the colour of their temperature, and the living room's last 24 hours](docs/pictures/climate.webp) |
| Tap a lamp to switch it, or drag across a room to dim it. The light on the plan follows. | Rooms have the colour of their temperature or humidity. Tap one for its thermostat and its last day, week or month. |
| **Chores** | **Music and films** |
| ![The Chores tab under a blue sky with clouds: the hall and the kitchen are picked for the robot, and the dishwasher has 48 minutes left](docs/pictures/chores.webp) | ![The music library over the plan in a thunderstorm, with the record player beside it](docs/pictures/music.webp) |
| Tap rooms to send a robot vacuum there. Washer, dryer and dishwasher say how long they have left. | Play from your library, move the music to another speaker, and dim the lights for a film. |

- **It says what matters.** Smoke, a leak, an open door or a finished wash is in one line at the top. What is offline or low on battery is one
  tap away.
- **It shows what you have.** One floor or several, two robots or none. What your home doesn't have isn't on the screen.
- **Choose the sky.** [Background style](docs/cards.md#background-style) offers the original sky, abstract or subtle weather and still ribbons of colour.
- **It works with any brand.** Basics for lights, thermostats, locks, blinds, robots, appliances and speakers, more for some brands, and a
  place on the plan for anything else, such as a mower or a camera. [What works with which device](docs/devices.md#what-works-today)
- **It speaks your language,** if that is [English, French, German or Icelandic](languages/README.md), in °C or °F. Others can be added.

## On every screen

The same map on phones, folding phones, tablets and computers:

![The Home Map on three phones with ribbons at sunset on Home and abstract weather showing fog on Lights and a storm on Climate](docs/pictures/phones.webp)

A small touch screen on the wall of a room gets a card of its own:

![The room panel: a thermostat, the room's light, music and its buttons](docs/pictures/panel.webp)

## Set up your home

**The recommended way is an LLM.** It does all of it for you: it installs the cards and describes your home, with its rooms, devices, buttons and floor plan, in [one
document](config/README.md) inside your Home Assistant. It makes later changes the same way, and you can make each of them yourself too: the settings have [a form for everything, and the floor plan to drag
things on](docs/cards.md#home-settings).

1. Give an LLM access to your Home Assistant through [ha-mcp](https://github.com/homeassistant-ai/ha-mcp).
2. Give it a picture of your home with one length you know, and this sentence:

   > Set up the cards from https://github.com/einarhg/home-assistant-cards in my Home Assistant. Follow docs/setup.md.

3. Answer [a few questions](docs/setup.md#the-questions). It draws your floor plan, and shows you what it will make before it makes it.

To try the cards by hand first, [start with one room](docs/setup.md#by-hand-start-with-one-room) in Home Assistant itself. An LLM can go on from there.

For a device that the cards don't know well yet, it offers to write [a module](docs/devices.md). [The guide](docs/setup.md) also works
without an LLM, and says which versions and browsers the cards need.

## Cards

All are in one file. [docs/cards.md](docs/cards.md) says what each does.

| Card | What it is | Lovelace type |
|---|---|---|
| Home Map | The floor plan, with tabs for Lights, Climate and Chores, music and films beside it, and [Security and Energy](docs/tabs.md) to build on | `custom:floorplan-panel-card` |
| Room panel | A small touch screen in one room | `custom:room-panel-card` |
| Lights | Every light, by room | `custom:lights-panel-card` |
| Heating by room | The last day, week or month of each room | `custom:heating-history-card` |
| Films | The lights for a film, and the player | `custom:movie-night-card` |
| Home health | What is offline, silent or low on battery | `custom:home-health-card` |
| Home settings | What needs repair, what could be added, a request to give an LLM, a form for every setting, and the floor plan to drag things on | `custom:home-settings-card` |
| Small cards for any dashboard | Greeting, washer, climate, rooms, robot vacuum, music, all devices | `custom:fancy-hero-card`, `custom:fancy-washer-card`, `custom:fancy-climate-card`, `custom:fancy-rooms-card`, `custom:fancy-vacuum-card`, `custom:fancy-music-card`, `custom:fancy-devices-card` |

## Documentation

| For your home | |
|---|---|
| Set it up | [docs/setup.md](docs/setup.md), [docs/floor-plan.md](docs/floor-plan.md) |
| Change its settings | [config/README.md](config/README.md), [docs/settings.md](docs/settings.md) |
| Use the cards | [docs/cards.md](docs/cards.md) |
| Find out which devices work, and add support for others | [docs/devices.md](docs/devices.md) |
| Build a tab for security or energy with what your home has | [docs/tabs.md](docs/tabs.md) |
| Correct a text, or add a language | [languages/README.md](languages/README.md) |
| Add the helpers and automations that some cards need | [home-assistant/README.md](home-assistant/README.md) |

| For the code | |
|---|---|
| Try it, test it and release it | [docs/development.md](docs/development.md) |
| See how it is organised | [docs/architecture.md](docs/architecture.md) |
| Follow the rules for changes, for people and LLMs | [AGENTS.md](AGENTS.md) |
| Find out why it is built this way | [docs/decisions.md](docs/decisions.md) |

Something is wrong or missing? [Open an issue](https://github.com/einarhg/home-assistant-cards/issues). The home in the pictures is
[made up](config/townhouse/settings.json).

## Licence

Copyright (C) 2026 einarhg. [GNU Affero General Public License](LICENSE), version 3 only.

Anybody may use the cards and change them, companies too. Whoever passes them on, or lets others use a changed version over a
network, gives those people its source code under the same licence. Versions up to 2.10.0 came out under the MIT licence.

The cards contain [lit-html](https://github.com/lit/lit), which has the BSD 3-Clause licence.
