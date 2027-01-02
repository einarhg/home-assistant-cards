# Customize the Home Map tabs

| Goal | Setting | Effect |
|---|---|---|
| Reorder or hide built-in tabs | [`home.tabs`](settings.md#home) | Replaces the default list. Include every built-in tab you want to keep |
| Show what the home uses now | [`flows`](#say-what-each-reading-is) of the devices | Begins the tab Energy with the grid, the sun, the battery and what uses power |
| Add Security or Energy | Include `security` or `energy` in that list, then [assign devices](#only-settings) | Uses the map, badges and a list ordered by warnings |
| Add a custom tab | [`home.collections`](#collections) with `map: true` | Appends a named list of devices, buttons and local links |
| Add a list on another dashboard | [`custom:fancy-devices-card`](cards.md#pages-and-small-cards) with `collection` | Reuses the collection by ID, even without a map |

Keep collection IDs out of `home.tabs`. The rest of this guide covers Security and Energy.
For more ideas, see the [townhouse](../config/townhouse/settings.json).

[Setup steps](#step-by-step) · [Security](#security-what-to-look-for) · [Energy](#energy-what-to-look-for) · [Rules](#rules-that-keep-these-tabs-honest)

## What is there already

Every tab can be left out, and these two are only there once [`home.tabs`](settings.md#home) lists them. Then:

- The side panel has a list of the devices of the tab. Each has its name, status and available controls. Cameras offer **Live view**. **More** opens Home Assistant’s own details.
- What there is a [warning](cards.md#home) about comes first.
- A device needs neither a room nor a place on the plan. With a place, its badge shows on this tab, and those of all other devices don't.
- Locks, cameras, doors to the outside and detectors are on Security by themselves. Any other device says where it belongs with `tab`.

## Three ways to fill a tab

Take the first one that is enough.

| | For | Needs |
|---|---|---|
| [**Settings**](#only-settings) | What one device says: an alarm system, a garage door, a meter, a charger | ha-mcp, or the forms by hand |
| [**A private module**](#a-module-that-puts-things-together) | Combine readings or define a warning | Reviewed JavaScript in the settings |
| [**A pull request**](#a-pull-request) | A picture, a drawing, something to drag | This repository, and a yes from the owner |

### Only settings

Merge these fields into an existing document that has a `hall` room. Keep unrelated devices and adjust the entity IDs and plan coordinates.
Use [`kind: "other"`](devices.md#any-other-device) for a device without a dedicated kind. Its `entity` provides the main state,
`entities` supplies facts and buttons, and `controls` defines adjustable values.

```json
{
  "home": { "tabs": ["home", "lights", "climate", "chores", "security", "energy"] },
  "devices": [
    { "id": "alarm", "kind": "other", "name": "House alarm", "tab": "security", "room": "hall", "at": [75, 335], "entity": "alarm_control_panel.house" },
    { "id": "garage-door", "kind": "other", "name": "Garage door", "tab": "security", "entity": "cover.garage_door" },
    { "id": "inverter", "kind": "other", "name": "Solar panels", "icon": "mdi:solar-power", "tab": "energy", "entity": "sensor.inverter_power",
      "entities": { "today": "sensor.inverter_energy_today" } }
  ]
}
```

These show as "House alarm · Armed night", "Garage door · Closed", and "Solar panels · 4.2 kW" with "Today 18.4 kWh" below it. A sensor of a window, a door or a garage
door says "Open" or "Closed". A [heater](settings.md#kind-heater), an appliance or a curtain can have a `tab` too.

### A module that puts things together

One meter says little. What it means takes the other readings, and how this home is wired. Make one device for all of it, name what it reads in `entities`, and
write [a private module](devices.md#writing-a-private-module) that says it in words. No device in Home Assistant has to exist for that.

For energy try [`flows`](#say-what-each-reading-is) first: they need no code. [The townhouse](../config/townhouse/modules/house-energy.js) has both, and its module
only adds what that home knows: a power that stands still for a day is a stuck sensor. For Security it looks like this:

```json
{ "id": "windows", "kind": "other", "name": "Windows", "icon": "mdi:window-closed-variant", "tab": "security", "module": "windows",
  "entity": "binary_sensor.office_window", "entities": { "office": "binary_sensor.office_window", "bedroom": "binary_sensor.bedroom_window" } }
```

```js
/** @type {import('../../../src/devices/other/types.ts').PrivateOtherModule} */
export default ({ base, stateOf, isMissing }) => ({
  read(hass, windows) {
    const all = Object.values(windows.entities ?? {}).map((id) => stateOf(hass, id));
    const open = all.filter((state) => state === 'on').length, silent = all.filter(isMissing).length;
    return {
      ...base.read(hass, windows), offline: false,
      says: [open ? `${open} open` : silent ? '' : 'All closed', silent ? `${silent} not answering` : ''].filter(Boolean).join(', '),
      tone: silent ? 'attention' : open ? 'active' : 'good',
    };
  },
});
```

- **`base.read`** gives the facts already: "Office open", "Bedroom closed".
- **`tone`** says how much it matters: `''` or `good` is nothing, `active` colours the badge, `attention` is a reminder, `problem` a warning, and `danger` is the red
  banner on the map. On Security everything but `''` and `good` also keeps the headline from saying "All quiet", and so does `offline`.
- **`wattsOf(hass, id)`** gives a power in watts, whatever unit the sensor has, and nothing for a reading that is missing or that is an energy.
  **`powerText(watts)`** writes it. [All helpers](devices.md#writing-a-private-module).
- **`flows(hass, device)`** gives the [readings for **Now**](#say-what-each-reading-is), where a module knows better than `flows` in the settings. It answers a list of
  `{ is, watts, name, apart, why }`, with `watts` in the direction of the table below or `null`, and then `why`: `missing`, `stale` or `no power`. New in 3.6.0.
- Every entity it reads has to be in `entities` or `flows`: the screen follows only those.

### A pull request

A drawing of where the energy goes or a doorbell that rings needs a part of its own in the cards. [How](architecture.md#security-and-energy).
Start with a module: it shows what is worth drawing, and it works today.

## Step by step

1. **Look, and only read.** Which of the devices [below](#security-what-to-look-for) does the home have? Note each entity, its unit, and what it says now. Send no command.
2. **Ask the owner** the questions of the tab, all together, each with a suggestion.
3. **Settings first.** Give each device its `tab`, and list the tab in `home.tabs`. When there was no list, write the whole one: it replaces the usual tabs.
4. **Then a module,** if something only makes sense together. Compare what it says with what Home Assistant shows, also with a reading missing.
5. **Show the owner what you would save,** and wait for a yes. [How to save it](setup.md#changing-it-later).
6. **Look at the tab** together, on the phone too. On `/home-cards` the page says whether the module works.

## Security: what to look for

`alarm_control_panel`, `lock`, `camera`, `siren`, `event` of a doorbell, a `cover` that is a garage door or a gate, and `binary_sensor` with the class `door`, `garage_door`, `window`,
`opening`, `smoke`, `gas`, `carbon_monoxide`, `moisture`, `tamper` or `problem`. The report on `/home-cards` lists most of them, with their `tab`.

**Ask the owner:**

- Which doors and windows have to be closed when nobody is home? One that is open for air all summer doesn't belong on this tab.
- Which door is inside the home? It gets `inside`, and is no longer on this tab.
- What should warn on every tab, and what is only worth seeing here?
- Who sees this screen? A tablet by the front door tells a visitor what is open.

An alarm system needs no module: one that waits for its code, goes off or doesn't answer warns by itself.

### The counts on Security

Above the list the tab counts what its devices say. There is nothing to set, and a single device has none: its row is enough.

| Row | Counts | As |
|---|---|---|
| An alarm system by its name | Each `alarm_control_panel` | What it says, such as "Pending" or "Armed night" |
| **Locks** | Devices of the kind `lock` | jammed, unlocked, open, unavailable, moving, locked |
| **Doors and windows** | `door` and `cover`, and an `other` whose `entity` is a cover or has the class `door`, `garage_door`, `window` or `opening` | open, unavailable, moving, closed |
| **Cameras** | `camera` | sees motion or a person, unavailable (the picture or a sensor), clear |
| **Detectors** | `smoke`, `carbon-monoxide`, `gas`, `leak` | in alarm, unavailable, clear |
| **Other devices** | Any other device that doesn't answer | unavailable |

- **The row with the worst in it is first:** an alarm that waits or goes off, a jammed lock or a detector in alarm, then what is unlocked, open, sees motion or is unavailable.
- **A device with a module isn't counted,** unless it doesn't answer: only the module knows what its readings mean. Its row says it.
- **The list below** has what there is a warning about first, then what is unlocked or open or sees motion, and the rest in the order of the settings.
- **No countdown is made up.** An alarm system shows the state that it gives, and its own dialog under **More** has the rest.

### Cameras

Choose **Camera** in the device settings. Pick a `camera` entity that plays live video in Home Assistant and place the badge on the plan.
For [UniFi Protect](https://www.home-assistant.io/integrations/unifiprotect/), choose the stream you want from the camera’s entities. Link the optional motion and person **binary sensors**
if the model offers them. Choose sensors that stay on during detection, not events that report a time.

```json
{ "id": "drive-camera", "kind": "camera", "name": "Driveway", "at": [676, 758], "entity": "camera.driveway",
  "motion": "binary_sensor.driveway_motion", "person": "binary_sensor.driveway_person",
  "direction": 180, "angle": 70, "range": 5 }
```

Use your own IDs and coordinates. Set **Which way it looks** to draw a cone, which only shows on Security. On the unrotated plan, 0° points up and 90° points right.
The angle gives the full width, and the range gives the distance in metres. They default to 90° and 4 metres. The cone brightens
with the badge. It ends at walls and windows and goes on through doorways. Furniture isn’t in its way. Either sensor lights the badge. Person detection takes priority when both are on.
Recording and watching leave the badge quiet. A missing sensor or unavailable camera prevents “All quiet”.
Existing `other` devices keep their behavior. To switch, use `kind: "camera"` and put the sensor IDs directly on the device
instead of in `entities`. Remove settings specific to `other`.

## Energy: what to look for

`sensor` with the class `power` or `energy`: the meter to the grid, solar panels, a battery, a charger, a heat pump, sockets that measure. With ha-mcp
`ha_manage_energy_prefs` says what Home Assistant's own Energy dashboard uses: only read it.

**Ask the owner, and try it on what the sensors say now:**

- Is the meter above 0 while the home takes power, or while it gives some back? Some homes have a sensor for each direction.
- The same for the battery: above 0 while it charges, or while it gives?
- Which loads are behind another one that is measured too? A car on a charger behind the house meter is a part of what the house uses.
- Which one reading should be there at a glance?

### Say what each reading is

With `flows` a device says what its power sensors stand for. Then the tab begins with **Now**: what the home uses, the grid, the sun and the battery in words, and what
single things use. Without any the tab is only the list of devices. This is new in 3.6.0.

```json
{
  "home": { "tabs": ["home", "lights", "climate", "energy"], "flows_complete": true },
  "devices": [
    { "id": "house", "kind": "other", "name": "House", "tab": "energy", "entity": "sensor.grid_power", "flows": [
      { "is": "grid", "entity": "sensor.grid_power" },
      { "is": "solar", "entity": "sensor.solar_power" },
      { "is": "battery", "entity": "sensor.battery_power", "above_zero": "gives" }
    ] },
    { "id": "charger", "kind": "other", "name": "Car charger", "tab": "energy", "entity": "sensor.charger_status", "flows": [
      { "is": "load", "entity": "sensor.charger_power" }
    ] }
  ]
}
```

| `is` | The reading | Above 0 | Below 0 |
|---|---|---|---|
| `grid` | The meter to the grid | The home takes power | It gives some back |
| `solar` | Solar panels, or anything else that only makes power | They make it | What their inverter uses at night |
| `battery` | A battery of the home | It charges | It gives power to the home |
| `home` | A meter for all that the home uses | It uses power | – |
| `load` | One thing that uses power | It uses power | – |

- **Which way a sensor counts** nobody can tell from its name. Look at it while you know what happens, such as at night, when the home takes from the grid. If above 0 means
  the other way than in the table, set `"above_zero": "gives"`. Only `grid` and `battery` have it.
- **A sensor for each direction:** `entity` has one and `other_way` the other.
- **Power, not energy:** a sensor in W, kW or MW, in any mix. One in kWh is a sum over time, and shows as "Measures no power".
- A repeated sensor, including one used for the reverse direction, makes that total unreliable. Settings warns on both fields.
  The tab still shows individual readings and any independent total. Loads do not count toward either sum.
- **`flows_complete`** says that the grid, all solar panels and all batteries are there. Only you can know that, and only then do the cards work out what the home uses.
  With a meter for all of it (`home`) they show that one, and no sum.
- **`apart`** is for a load that the home's meter doesn't see, such as a charger with a contract of its own.
- **`report_minutes`** of the device counts for its `flows` too: an older reading is none.

**The rules of the sum**

1. What a home uses is what the grid gives, and the sun, less what the battery takes. With 1.1 kW from the grid, 4.2 kW of sun and 0.8 kW into the battery that is 4.5 kW.
2. A load is never added. A car that draws 3.6 kW is in the 4.5 already: adding it would say 8.1. The row says that it is a part.
3. There is no sum while one of its readings is missing, too old or no power. Nothing is counted as 0 instead.
4. There is none either when the readings contradict each other: less than nothing, less than the largest load in it, or something else than the home's own meter. Meters don't
   tell at the same moment, so 50 W or 5% may be between them. Loads are never added up for this: a charger behind the garage's meter is measured twice. A load with `apart`, and
   a heater without `flows`, don't count here. The home's own meter is held against the largest load too, also where there is no sum. It stays there to be seen, and the tab says
   that something is wrong. Only one below zero, however little, is no consumption at all: it is listed with what it says, and probably counts the other way round.
5. A meter that would count twice in a sum hides that sum, whether the basics or a module reads it. A module that makes a reading of its own answers for it.
6. What is left over isn't shown as "other": loads may be measured twice, one behind another.
7. The home's own meter comes before the sum. While it is silent, **Now** says why, and has the sum if `flows_complete` allows one. The tab says which of the two it is:
   "Measured" or "Calculated consumption".
7. The two bars, what comes in and what goes out, show only while all of it is known, as much goes out as comes in, and the home uses in them what the number above says. They
   don't say which of it goes where: nobody measures that. What an inverter uses at night goes out, as "Solar inverter".
8. A [heater](settings.md#kind-heater) on this tab that measures its `power` is among what uses it, without `flows`. Whether it is behind the home's meter isn't claimed.

**Each reading shows once.** What **Now** and "What uses power" say isn't repeated in the list of devices below. A device keeps its name there, its buttons, **More**, all that is
wrong, and everything that its module says. A home that only measures single loads has no **Now**.

**A car and its charger are two devices.** The charger knows what it draws, the car how full it is. Don't put them together by what they do at the same time: a guest
may be charging. Show how old the reading of a car is that sleeps, and never wake it for a screen.

## Rules that keep these tabs honest

- **What isn't known is said, or left out.** A missing reading is never 0, and nothing here says "secure".
- **No button disarms or unlocks.** The cards leave that to Home Assistant's own dialog, and leave out a button of a module that would do it. Don't get
  around that with a script.
- **A button that starts or opens something** gets `confirm: true`.
- **No camera picture until somebody asks for it.** Some cameras wake for one, and the screen may hang where visitors see it. Tap the badge or **Live view** to open it.
- **What must happen while no screen is open** is an automation in Home Assistant: a window that is open too long, a siren, a message to a phone.
- **What a screen hides isn't protected.** Everybody who can log in can see it. Rights are up to Home Assistant.

## What the cards leave to you

On purpose, because no two homes agree on them: prices, sums of other readings than [`flows`](#say-what-each-reading-is), long histories (**More** has them), which car is at which charger, who rang and when, camera recordings,
and which windows count before leaving. If you build something that would make sense in any home with that device, [offer it](devices.md#private-or-a-pull-request).

## Collections

A [collection](settings.md#homecollections) groups existing devices and buttons in named sections.
Ask an LLM for one, or make it under **Settings → Collections**: pick the devices and buttons, and put them in order.
The form gives the collection and each button in it an ID, and keeps that when the name changes.
A device or button can appear in several collections and keeps its confirmations and warnings.

To [edit the document](../config/README.md#changing-it) instead, give each button that you refer to a stable `id` in [`actions`](settings.md#actions).
For a garden with device `pump` and button `water`, merge this entry into the `home.collections` array.

```json
[
  {
    "id": "garden",
    "name": "Garden",
    "map": true,
    "icon": "mdi:sprout",
    "sections": [{
      "name": "Irrigation",
      "devices": ["pump"],
      "actions": ["water"],
      "links": [{ "name": "History", "page": "/garden-view/history" }]
    }]
  }
]
```

`map: true` appends a tab after the built-in tabs in collection order. Leave it out for a standalone list.
On any dashboard use `type: custom:fancy-devices-card` with `collection: garden`.
The link opens an existing local dashboard. A chart or camera view can live there.
