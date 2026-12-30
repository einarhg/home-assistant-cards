# Home cards for Home Assistant

Your floor plan is the dashboard. Draw your home, put each lamp where it hangs, and choose what every screen can control.

![The Home Map of a townhouse on a clear night. Warm lamplight falls on the floors, with music, weather and buttons beside the plan](docs/pictures/home-cards.webp)

<p align="center">
  <strong><a href="#set-up-your-home">Get started</a></strong> &nbsp; · &nbsp;
  <a href="#customize-your-home">Customize</a> &nbsp; · &nbsp;
  <a href="#photo-frame">Photo frame</a> &nbsp; · &nbsp;
  <a href="docs/devices.md#what-works-today">Device support</a> &nbsp; · &nbsp;
  <a href="#documentation">Guides</a>
</p>

## Customize your home

Decide which lights follow the room switch and give each wall panel its own shortcuts. Edit [one set of settings](config/README.md) for every screen, right in Home Assistant.

![Home settings with a sofa selected for resizing on the left and the same floor on a phone at sunset on the right](docs/pictures/design.webp)

**Draw it yourself** in the [floor plan editor](docs/cards.md#the-floor-plan-by-hand) or **start from a picture** with [an LLM](#with-an-llm). Drag walls, windows and furniture into place. Aim spotlights, trace light strips and set north so the sun falls through the right windows.

## Pick the sky

Preview your home by day, at dusk and at night. Choose [detailed weather, softer motion or still ribbons of colour](docs/cards.md#background-style). The light on the floor still follows the sun and your lamps.

![The four background choices at dusk in Home settings. Classic, Abstract weather, Subtle weather and Ribbons](docs/pictures/skies.webp)

## Build a tab around a routine

In this townhouse, the **Garage** tab puts the car charger, garage door and dryer together. Check when the car will be ready, change the charging limit or open the door with a confirmation tap.

![A custom Garage tab with a solar-only charger set to 16 A, a garage door button and the dryer beside the plan](docs/pictures/garage.webp)

[Make your own collection](docs/tabs.md#collections) from existing devices, buttons and links. Show it on the map or as a standalone card. You can also reorder the built-in tabs and add [Security and Energy](docs/tabs.md).

## Control each room from your phone

![Three views of the same home. A vacuum set to clean two rooms, coloured lamps upstairs and a downstairs temperature map in the snow](docs/pictures/controls.webp)

- **[Chores](docs/cards.md#chores)** · Pick the hall and kitchen, then send a compatible vacuum to just those rooms. Keep a [laundry reminder](home-assistant/README.md#a-finished-load-that-is-still-inside) until you empty the machine.
- **[Lights](docs/cards.md#lights)** · Drag across a room to dim it. Adjust a single bulb or [keep the desk lamp independent](config/README.md#example) when you switch off the room.
- **[Climate](docs/cards.md#climate)** · Colour the plan by temperature or humidity. Tap a room for its thermostat and a day, week or month of history.

Warnings for open doors, leaks and smoke appear above the map. The heart opens [Home health](docs/cards.md#home-health), where you can track down a silent sensor, an offline device or a failing battery.

## From the kitchen to the sofa

Pick an album, add tracks to the queue and move the music to another speaker with [Music Assistant](docs/cards.md#music-and-films).

![Music Assistant albums and playlists over the floor plan with a record player and controls to move playback between speakers](docs/pictures/library.webp)

For movie night, [tap a poster](docs/cards.md#new-to-watch) to start or resume a Plex film, and let it set the lights too. Each group of lamps has its own brightness. The lights can also [follow Plex's own player](home-assistant/README.md#films). Pause for a break and they come up. Turn off the TV and the room returns to its previous lighting.

## Photo frame

**New in v3.3.0** · A [room panel](docs/cards.md#room-panel) can show the thermostat, lights and music while you use it, then display a favourite photo with the time and weather. The first tap brings back the controls without activating them.

![The same wall panel in use and idle, showing room controls and a mountain fjord at sunset](docs/pictures/photo-frame.webp)

Choose a [media folder and idle delay](docs/cards.md#photos-when-nobody-uses-the-screen) in **Settings → General**. Exclude individual room panels with `hide: [photos]`. On Home Map, tap the heart and enable **Photos on this screen** on each tablet you choose. Guest mode keeps photos hidden.

## Set up your home

Start with [one room](config/studio/settings.json), [a flat](config/example/settings.json) or [two floors](config/townhouse/settings.json). You can use the smaller cards before you have a floor plan.

### With an LLM

Connect your assistant through [ha-mcp](https://github.com/homeassistant-ai/ha-mcp). For a map, attach a floor plan image with one known measurement. Copy this request.

> Set up Home cards from https://github.com/einarhg/home-assistant-cards in my Home Assistant. Follow docs/setup.md for the release you'll install. Inspect my areas and devices, suggest defaults and ask only what you need. Show me the plan and proposed changes before saving anything.

Already installed? Open **Home Map → heart → Settings → Ask an LLM**. Review the request and add what you want to change.

### By hand

1. As an administrator, open **Settings → Marketplace**. Add `https://github.com/einarhg/home-assistant-cards` as a custom **Dashboard** repository and [install Home cards](docs/setup.md#6-install).
2. Choose **Add card → Home settings → Start with one room**. Select an area, check the suggested entities and save.
3. Open `/home-cards` and choose **Make a dashboard**. [Add rooms and devices](docs/setup.md#by-hand-start-with-one-room) whenever you're ready.

[Check compatibility](docs/setup.md#versions-and-browsers) · [Change an installed home](docs/setup.md#customize-an-installed-home) · [Add a private device module](docs/devices.md#writing-a-private-module)

## Cards

One installation includes **14 cards**. Use Home Map on a dedicated dashboard, a Room panel on a wall screen or the [seven small cards](docs/cards.md#pages-and-small-cards) on an existing dashboard.

<details>
<summary>Card names and Lovelace types</summary>

| Card | Lovelace type |
|---|---|
| [Home Map](docs/cards.md#home-map) | `custom:floorplan-panel-card` |
| [Room panel](docs/cards.md#room-panel) | `custom:room-panel-card` |
| [Lights](docs/cards.md#pages-and-small-cards) | `custom:lights-panel-card` |
| [Heating by room](docs/cards.md#heating-by-room) | `custom:heating-history-card` |
| [Films](docs/cards.md#films) | `custom:movie-night-card` |
| [Home health](docs/cards.md#home-health) | `custom:home-health-card` |
| [Home settings](docs/cards.md#home-settings) | `custom:home-settings-card` |
| Greeting | `custom:fancy-hero-card` |
| Appliance | `custom:fancy-washer-card` |
| Thermostats | `custom:fancy-climate-card` |
| Room tiles | `custom:fancy-rooms-card` |
| Vacuum | `custom:fancy-vacuum-card` |
| Music | `custom:fancy-music-card` |
| Devices and collections | `custom:fancy-devices-card` |

</details>

The cards follow each person’s [language preferences](languages/README.md) in English, French, German and Icelandic. You can also choose a shared language and change labels for your home.

## Documentation

[What's new and upgrade guidance](CHANGELOG.md) · [Published releases](https://github.com/einarhg/home-assistant-cards/releases)

**For your home** &nbsp; [Setup](docs/setup.md) · [Floor plan](docs/floor-plan.md) · [Card guide](docs/cards.md) · [Settings reference](docs/settings.md) · [Devices](docs/devices.md) · [Tabs](docs/tabs.md) · [Blueprints](home-assistant/README.md)

**For contributors** &nbsp; [Project rules](AGENTS.md) · [Architecture](docs/architecture.md) · [Decisions](docs/decisions.md) · [Testing and releases](docs/development.md) · [Report an issue](https://github.com/einarhg/home-assistant-cards/issues)

[![Latest release](https://img.shields.io/github/v/release/einarhg/home-assistant-cards)](https://github.com/einarhg/home-assistant-cards/releases)
[![Dashboard tests](https://github.com/einarhg/home-assistant-cards/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/einarhg/home-assistant-cards/actions/workflows/test.yml)
[![AGPL-3.0 licence](https://img.shields.io/github/license/einarhg/home-assistant-cards)](LICENSE)

## Licence

Copyright © 2026 einarhg. [GNU Affero General Public License, version 3 only](LICENSE). Versions through 2.10.0 were released under the MIT licence. Includes [lit-html](https://github.com/lit/lit) under the BSD 3-Clause licence.
