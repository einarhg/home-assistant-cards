# Home cards for Home Assistant

**Turn your floor plan into a live control panel.** Tap a lamp where it hangs, drag across a room to dim it, or pick the rooms your robot should clean. Sunlight moves through your windows and the sky follows your local weather.

[![Latest release](https://img.shields.io/github/v/release/einarhg/home-assistant-cards)](https://github.com/einarhg/home-assistant-cards/releases)
[![Dashboard tests](https://github.com/einarhg/home-assistant-cards/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/einarhg/home-assistant-cards/actions/workflows/test.yml)
[![AGPL-3.0 licence](https://img.shields.io/github/license/einarhg/home-assistant-cards)](LICENSE)

[Get started](#set-up-your-home) · [Customize your home](#customize-your-home) · [Device support](docs/devices.md#what-works-today) · [All cards](#cards)

![Home Map on a tablet in daylight and a phone at night, with room temperatures, lighting, weather and music](docs/pictures/home-map.webp)

**New in v3.3.0** · Turn an idle wall panel or tablet into a [photo frame](docs/cards.md#photos-when-nobody-uses-the-screen) with the time and weather. Choose an album in Home Assistant, set the delay and decide which screens show it. The first tap dismisses the photo without pressing anything underneath.

## Explore the map

| [Lights](docs/cards.md#lights) | [Climate](docs/cards.md#climate) |
|---|---|
| ![Lamps illuminating the plan on a rainy evening, with individual brightness controls](docs/pictures/lights.webp) | ![Temperature map in the snow with a 24-hour chart for the living room](docs/pictures/climate.webp) |
| Aim spotlights, trace light strips and see each bulb's colour on the floor. Pick a scene or adjust a single lamp. | Switch between temperature and humidity. Tap a room to adjust its thermostat or explore a day, week or month of history. |
| **[Chores](docs/cards.md#chores)** | **[Music and films](docs/cards.md#music-and-films)** |
| ![Hall and kitchen selected for cleaning with 48 minutes left on the dishwasher](docs/pictures/chores.webp) | ![Album covers and record player over the map during a thunderstorm](docs/pictures/music.webp) |
| Send a compatible vacuum to selected rooms. Check how long a wash has left and keep a reminder until it's emptied. | Move a Music Assistant queue between speakers, resume a Plex film or [set the lights](home-assistant/README.md#films) to brighten during intermission. |

A leak, smoke alarm or open door appears above the plan. Tap the heart for [Home health](docs/cards.md#home-health) to find offline devices, low batteries and sensors that have gone quiet.

## Customize your home

One [settings document](config/README.md) in Home Assistant drives every screen. Start with one room and add floors, devices and controls as you go. Everyday changes need no build or code edits.

- **Draw your space.** [Drag walls, doors, furniture and lamps](docs/cards.md#the-floor-plan-by-hand) into place. Set north for accurate shadows. Choose a [background](docs/cards.md#background-style) from detailed weather to still ribbons of colour.
- **Decide what a tap does.** [Keep a desk lamp on](config/README.md#example) when you switch off the room. Give a script its own button, limit it to certain room panels or require a second tap.
- **Build your own tabs.** Reorder the built-in tabs, add [Security and Energy](docs/tabs.md) or group devices, actions and links into a [custom tab](docs/tabs.md#collections) for the garden.
- **Make it familiar.** Follow each person's profile in [English, French, German or Icelandic](languages/README.md), with °C or °F and a 12- or 24-hour clock. Change the wording for your household.
- **Extend device support.** Start with [standard Home Assistant controls](docs/devices.md#what-works-today). A [private module](docs/devices.md#writing-a-private-module) can interpret a new integration's states and commands.

![Three phone layouts showing sunset ribbons, abstract fog and storm clouds](docs/pictures/phones.webp)

For a small wall screen, use the [Room panel](docs/cards.md#room-panel). Give each room its own shortcuts and [wake-up routine](home-assistant/README.md#a-wake-up-alarm) with gradual lighting and curtains.

![Landscape room panel with a thermostat, lights, music and custom buttons](docs/pictures/panel.webp)

## Set up your home

### With an LLM

Connect an assistant to Home Assistant through [ha-mcp](https://github.com/homeassistant-ai/ha-mcp). For a [whole-home setup](docs/setup.md#set-up-the-whole-home) with a map, attach a floor plan image and one known measurement to this request.

> Set up Home cards from https://github.com/einarhg/home-assistant-cards in my Home Assistant. Follow docs/setup.md for the release you'll install. Inspect my areas and devices, suggest defaults and ask only what you need. Show me the plan and proposed changes before saving anything.

To change an existing setup, open **Home Map → heart → Settings → Ask an LLM**. Review the request, copy it and add what you want to change.

### By hand

1. As an administrator, open **Settings → Marketplace**, add this repository as a custom **Dashboard** repository and [install Home cards](docs/setup.md#6-install).
2. On a dashboard, choose **Add card → Home settings → Start with one room**. Select an area, check the suggested entities and save.
3. Open `/home-cards` and choose **Make a dashboard**. You can [start without a floor plan](docs/setup.md#by-hand-start-with-one-room) and draw one later.

Check [version and browser requirements](docs/setup.md#versions-and-browsers). Browse the example homes for [one room](config/studio/settings.json), [a flat](config/example/settings.json) or [the two-storey townhouse](config/townhouse/settings.json) used in the pictures.

## Cards

One installation includes all 14 cards. See the [card guide](docs/cards.md) for dashboard options and gestures.

| Card | Best for | Lovelace type |
|---|---|---|
| [Home Map](docs/cards.md#home-map) | A dedicated dashboard with a single panel view | `custom:floorplan-panel-card` |
| [Room panel](docs/cards.md#room-panel) | A landscape touch screen in one room | `custom:room-panel-card` |
| [Lights](docs/cards.md#pages-and-small-cards) | All lights grouped by room | `custom:lights-panel-card` |
| [Heating by room](docs/cards.md#heating-by-room) | Comparing climate history | `custom:heating-history-card` |
| [Films](docs/cards.md#films) | Playback and lighting presets | `custom:movie-night-card` |
| [Home health](docs/cards.md#home-health) | Troubleshooting devices | `custom:home-health-card` |
| [Home settings](docs/cards.md#home-settings) | Editing, previewing and checking changes | `custom:home-settings-card` |

The [seven small cards](docs/cards.md#pages-and-small-cards) bring a greeting, appliances, climate, rooms, vacuum, music or a device list to an existing dashboard.

## Documentation

| Task | Guides |
|---|---|
| Set up or change a home | [Setup and LLM workflow](docs/setup.md) · [Floor plan](docs/floor-plan.md) · [Settings reference](docs/settings.md) |
| Connect devices and automations | [Device modules](docs/devices.md) · [Custom tabs](docs/tabs.md) · [Blueprints](home-assistant/README.md) |
| Contribute | [Project rules](AGENTS.md) · [Architecture](docs/architecture.md) · [Decisions](docs/decisions.md) · [Languages](languages/README.md) |
| Test and maintain | [Development and releases](docs/development.md) · [Report an issue](https://github.com/einarhg/home-assistant-cards/issues) |

## Licence

Copyright © 2026 einarhg. [GNU Affero General Public License, version 3 only](LICENSE). Versions through 2.10.0 were released under the MIT licence.
Includes [lit-html](https://github.com/lit/lit) under the BSD 3-Clause licence.
