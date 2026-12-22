# Devices

What the cards can do with which device, what to do when a home has something else, and how to add support for it.

A *device module* is the one place that knows how a brand or integration behaves: its status words, program codes, units
and special actions. Support comes in three levels:

- **Basics.** Home Assistant's own actions and states for that kind of device, such as `vacuum.start`. Works for any
  brand.
- **Full.** Somebody taught the project the rest of what the integration offers.
- **None.** The device is on no screen. It can still show up in Home health when it is offline or low on battery.

## What works today

| Device | Any brand | More with |
|---|---|---|
| Lights | On, off, brightness, warmth and colour, each only if the light can. Groups count and switch their members | Philips Hue: scenes in a sensible order, with icons |
| Thermostat | Target, mode, readings, heating or not (°C only) | Versatile Thermostat: warnings about safety mode and unreachable radiators |
| Robot vacuum | Start, pause, return, battery. A room, if the profile names an action that cleans it | Xiaomi through Xiaomi Miot: status in words, clean modes, dock jobs, part wear and reset, place on the map |
| Washer | – | Siemens through Home Connect Direct. Other Home Connect brands haven't been tried |
| Music | Play, pause, skip, volume, seek | Music Assistant: the library, and moving the music to another speaker |
| TV and films | – | Plex, on a TV that reports "Plex" as its source |
| Curtains | Open and close | – |
| Lock, door, smoke sensor | State, lock and unlock. The map unlocks through Home Assistant's own dialog, Overview and the greeting card with one tap. One of each | – |
| Weather | Any weather entity with a forecast | – |
| Hot tub | A switch and a power sensor. One | – |

Everything else has no support yet: dryers, dishwashers, lawn mowers, chargers, garage doors, fans, cameras, alarms. A
script can stand in for a single action, as a button on Overview.

## When a home has a device the project doesn't know

This applies when you set up a home, when a device is added or replaced, and when someone asks for something a device
can't do here yet.

1. **Look at the device first.** Find its make, model and integration, its entities with their states and attributes,
   and what its actions accept. With ha-mcp: `ha_get_device`, `ha_get_entity`, `ha_get_state`, `ha_list_services`. Only
   read. Don't press or start anything to see what happens.
2. **Compare it with the table above.** What works now, and what would the owner miss?
3. **Tell the owner, and offer to write a module.** Say what works, what is missing, what you would build, and ask when.
   Do it without being asked. An example:

   > **Your Roborock works with the basics. The rest needs a module.**
   > Works now: start, pause, return to the dock, battery.
   > Missing: what it is doing in words, dock jobs, wear of the brush and filter, its place on the map.
   > I can write a module for the Roborock integration, with tests. Other homes with a Roborock get it too.
   > Shall I write it now, later, or keep the basics?

4. **Until there is a module, keep the basics.** HA template entities can present a device in the form the cards expect.
   Only do that if the owner wants it now, and call it a stopgap.

Never do these instead of a module:

- Leave the device out without saying so.
- Test for a brand, model or entity ID in a card or in shared code.
- Put the brand's words in the profile. They are the same in every home that has the device.

## Writing a module

There is no `src/devices/` folder yet. [Phase 3 of the plan](any-home-plan.md#phase-3-device-modules) makes it, along
with the contract every module follows. Until then, brand code sits in the files listed under
[known exceptions](architecture.md#known-exceptions).

- **A fix or addition for a brand that is already there** goes next to what is there. Don't add checks for the brand
  anywhere else.
- **A second brand of the same kind** is the moment to do that kind's part of phase 3, and the owner should know that it
  is part of the job. First move the existing brand into a module of its own, without changing what it does. Then add
  the new one. Two brands never share a file, and code never chooses between brands with `if`.

The steps:

1. **Record the device.** Save its states and attributes in every situation you can see: idle, working, paused,
   returning, finished, error, offline. Replace IDs, names, serial numbers, pictures and positions with made-up ones.
   They become a fixture in `test/fixtures/` or `test/states.mts`.
2. **Write down what you know and how.** Which status words you saw, and which ones you only read about.
3. **Read before you act.** Turn every state into the project's own words. Show a word you don't know as it is.
4. **Then the actions.** Prefer Home Assistant's own over the integration's, such as
   [`vacuum.clean_area`](https://www.home-assistant.io/actions/vacuum.clean_area/) over a brand's room command. Try each
   one once on the real device, with the owner's yes.
5. **Test it:** a scenario for each state, a unit test for the words, and one that a missing entity hides its part.
6. **Document it:** the table above, and any new settings in [config/README.md](../config/README.md).

A module must:

- work when some of its entities are missing, and never throw on a state it hasn't seen,
- offer only what this device can do, so no button does nothing,
- give square metres, minutes, percent and °C, whatever the device reports,
- contain no entity ID, room name or habit of one home, and no HTML.

## A new kind of device

For something like a lawn mower or a car charger, ask first what the owner wants to see and do with it, and on which
screen. Start from Home Assistant's own entity type for it, if there is one. Then build in this order: what every device
of that kind offers, the basics for any brand, the module for this brand, the part of the screen, its place on the
cards. The owner agrees to the first and last before you write the rest.
