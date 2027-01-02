# Devices

[Support table](#what-works-today) · [Other devices](#any-other-device) · [Unsupported integrations](#when-a-home-has-a-device-the-project-doesnt-know) · [Private modules](#writing-a-private-module) · [Recovery](#when-it-fails)

A device module interprets the status words, program codes, units and actions of an integration.
Check `/home-cards` or `npm run report`, then confirm what the device actually exposes.

- **Basics** use standard Home Assistant states and actions such as `vacuum.start`. Leave `module` unset.
- **Integration support** adds the capabilities listed below. Use the [entity roles](settings.md#entities-of-a-device-by-module) for that module.
- **No dedicated support** still allows [Home health](cards.md#home-health) checks and often a [generic device](#any-other-device).
  Explain gaps and [offer a private module](#when-a-home-has-a-device-the-project-doesnt-know).

## What works today

| Device | Any brand | More with a module |
|---|---|---|
| Robot vacuum | Start, pause, return, find, suction, battery. Rooms, when its rooms are matched to areas in Home Assistant | `xiaomi-miot`, Xiaomi through Xiaomi Miot: status in words, clean modes, dock jobs, part wear and reset, place on the map, and a warning when it has made another map or lost a room |
| Washer, dryer, dishwasher | Running, paused, done, time left, "still inside", from a state in words, a switch, or only the power it uses. A word the cards don't know shows as it is. Start, pause and stop, if there are buttons | `home-connect`, Siemens through Home Connect Direct: programs, temperature and spin with what each program allows. `home-connect-cloud`, any brand through Home Assistant's own Home Connect: programs, pause, resume and stop. It was written from the integration's source and hasn't been tried on a machine |
| Speakers | Play, pause, skip, volume, seek | `music-assistant`: the library, and moving the music to another speaker |
| Films | Any player, or the TV itself | `plex`: a TV that reports "Plex" as its source. A Plex player alone can say that it plays long after it stopped. [What there is to watch](cards.md#new-to-watch), and a film on the TV's Cast player |
| Photos for [a screen that nobody uses](cards.md#photos-when-nobody-uses-the-screen) | Any folder of Home Assistant's media browser, with its files as they are | Immich: a size for the screen instead of the whole file, which may be of a kind that no browser shows |
| Lights | On, off, brightness, warmth and colour, each only if the light can. Groups count and switch their members | Philips Hue scenes come in a sensible order, with icons |
| Thermostat | Target or range, mode, readings, and what it is doing, in °C or °F | Versatile Thermostat: warnings about safety mode, and radiators and sensors that went silent |
| Lock | State, and locking with one tap. Unlocking opens Home Assistant's own dialog | – |
| Door | State, on the plan and as a warning. One with `inside` is no warning | – |
| Smoke, carbon monoxide, gas and leak detector | State, on the plan, and an alarm. Smoke, carbon monoxide and gas cover the room panel in red | – |
| Curtain, blind, shade, shutter, awning | Open, stop, close, and how far | – |
| Hot tub, water heater | On, off, heating by power, [what it is doing](#what-a-hot-tub-is-doing) and [read-only monitoring](cards.md#home) for manual reset | – |
| Weather, people, TV | State. The forecast of any weather entity, by the hour, by the day or both, and [official warnings](cards.md#home) | – |
| [Camera](tabs.md#cameras) | Live view on request, with optional motion and person sensors | Uses Home Assistant’s camera player, tried with UniFi Protect. [A cone on the plan](tabs.md#cameras) shows where it looks |
| [Any other device](#any-other-device): mower, charger, car, garage door, fan, humidifier, alarm system, cat feeder | What it is doing, on the plan and in its room, with facts and buttons of its own. Home Assistant's own details are a tap away | Its own words, warnings and buttons. The project has no such module yet |

Any number of each, also on one device: an alarm for smoke and carbon monoxide is two. A window or another opening with a sensor is [any
other device](#any-other-device), and says that it is open or closed. A script can stand in for a single action, as a button.

### What a hot tub is doing

A smart plug knows no temperature, and a tub's own thermostat tells nobody. But how it draws power over some days says enough:

| Its power | What it says |
|---|---|
| No pause for longer than it heats only to stay warm, 20 minutes unless set | Heating up. Where it was already warm for use: likely in use, with the cover off. After an hour, unless set, heating up again |
| On and off | Keeping its temperature. The average says which one, for how warm it is outside |
| No heat for half as long again, after it was warm for use | Cooling down. The heat that comes next is standby |

[An automation](../home-assistant/README.md#what-a-hot-tub-is-doing) works this out, and nothing else does: it goes on while no card is open. It keeps
what the tub is doing in helpers, and writes what it did in a calendar. The cards show both, once `record` of the [heater](settings.md#kind-heater)
names them. Without it a heater only says whether it draws power.

- It needs the power, with a number between that of the pump and that of the heating, and the temperature for use. With the temperature on standby and
  the power for each degree it knows the two apart. To find the last one, take a day on which the tub only kept one known temperature: its average
  power, divided by how many degrees warmer that is than the average outside. A tub that takes 600 W to stay at 38° when it is 8° outside has 20.
  It needn't be exact.
- The power sensor needs long-term statistics, which it has with a `state_class`. So does the sensor of how warm it is outside.
- It fits a tub that heats often and briefly. One that is insulated so well that it rests for hours on end needs a longer "Longest heating only to stay
  warm".
- In a hard frost, where it takes nearly all of its power only to stay warm, it can't be seen that somebody is in it.
- After a bath the tub draws on without a pause until it is warm again, and its power doesn't say when somebody got out. So a bath ends at "Longest
  time in it", or at the first pause before that. Set it to a little more than you usually stay in: whoever stays longer is "Heating up".

### Any other device

A device that is none of the kinds above has the kind `other`. It needs nothing but the entity that says what it is
doing:

```json
{ "id": "mower", "kind": "other", "name": "Mower", "room": "garden", "at": [180, 900], "entity": "lawn_mower.garden",
  "entities": { "battery": "sensor.mower_battery", "cut_edges": "button.mower_cut_edges" } }
```

- **On the plan** it is a badge at `at`. It lights up while the device is at work. A tap opens Home Assistant's own details, with
  all that they offer: the target of a humidifier, the buttons of a mower.
- **In its room** on the Home Map it says what it is doing. What `entities` names are its facts, such as "Battery 62%" or "Finished at 05:40", except
  a button, a script or a scene: that becomes a button, "Cut edges", which waits for a second tap.
- **In the list of all devices** behind [the heart](cards.md#the-heart), and on the small card `custom:fancy-devices-card`, it is in any case.
- **To set something** on it, name it in `controls`: `{ "charging": "switch.charger", "limit": "number.charger_limit", "mode": "select.charger_mode" }`. A number goes in steps
  within its bounds, a choice is a list, and a switch waits for a second tap. Nothing else can be set, also not what `entities` names. A lock or an alarm system can't be here.
- **What only tells when something happens,** such as `event.front_doorbell`, says when that was: "Ring at 12:04".
- **A reading that gets too old:** with `report_minutes` it counts for so many minutes. After that the device says "No news for 3 h", and on Security the home no longer says
  that all is quiet. Home Assistant tells the cards only about changes, so allow for how long the value may stand still. A warning stays. New in 3.1.0.
- **When it reports an error,** that is a warning on the Home Map and on the small greeting card.
- **A car** or an electric bike is one device, known by where it is or how far it went. The first draft takes none of its locks, thermostats or
  sensors for those of the room.
- **On a tab of its own.** With `tab` it is also on [Security or Energy](tabs.md), in a home that has these tabs. There it needs no room.
- **An alarm system** warns when it waits for its code or doesn't answer, and has [the red banner](cards.md#the-heart) when it goes off.

Its own words, a warning when it waits for somebody, or other buttons take [a module](#writing-a-private-module). What it can't
have is a look of its own: no picture on the card, no drawing on the plan, no page. That is [a new kind](#a-new-kind-of-device).

A robot vacuum, an appliance or anything else with a kind of its own never gets this one: it would lose what the cards know
about it.

## When a home has a device the project doesn't know

This applies when you set up a home, when a device is added or replaced, and when someone asks for something a device
can't do here yet.

1. **Look at the device first.** Find its make, model and integration, its entities with their states and attributes,
   and what its actions accept. With ha-mcp: `ha_get_device`, `ha_get_entity`, `ha_get_state`, `ha_list_services`. Only
   read. Don't press or start anything to see what happens.
2. **Compare it with the table above.** What works now, and what would the owner miss? A device without a kind can be shown
   as [any other device](#any-other-device). The report finds the ones Home Assistant has a type for, such as mowers and
   fans, and names what only has readings, such as a charger or a meter. What those readings mean it doesn't know: look at them yourself. On the settings
   page **Ask an LLM** on a device copies what Home Assistant says of it, and what the cards lack.
3. **Tell the owner, and offer to write a module.** Say what works, what is missing, what you would build, and how a
   [private module](#private-or-a-pull-request) would help. For example,

   > **Your Roborock works with the basics. The rest needs a module.**
   > Works now: start, pause, return to the dock, suction, battery, and cleaning single rooms.
   > Missing: what the dock is doing, wear of the brush and filter, its place on the map.
   > I can write a private module for the Roborock integration and store it in your settings.
   > Shall I write it now, later, or keep the basics?

4. **Keep the basics until the owner agrees.** Offer to share reusable work separately after the home works.

Never do these instead of a module:

- Leave the device out without saying so.
- Test for a brand, model or entity ID in a card or a feature.
- Put the brand's words in the settings. They are the same in every home that has the device.

## Writing a module

For a single home, start with [a private module](#writing-a-private-module). For project development,
check the relevant folder in [`src/devices/`](../src/devices/). The typical files are listed below.
Players use [separate contracts for libraries and films](../src/devices/player/types.ts).

| File | Holds |
|---|---|
| `types.ts` | The contract: what every module of this kind offers. Cards see only this |
| `general.ts` | The basics for any brand. A module can take over what it doesn't do better |
| `<integration>.ts` | One module: all that is known about one integration |
| `words.ts` | The words and icons on the screen, the same for every brand |
| `index.ts` | The list of modules, and what the cards import |

[vacuum/xiaomi-miot.ts](../src/devices/vacuum/xiaomi-miot.ts) is a big module, and
[vacuum/general.ts](../src/devices/vacuum/general.ts) a small one to copy.

1. **Record the device.** Save its states and attributes in every situation you can see: idle, working, paused,
   returning, finished, error, offline. Replace IDs, names, serial numbers, pictures and positions with made-up ones.
   They become the states of a test.
2. **Write down what you know and how.** Which status words you saw, and which ones you only read about.
3. **Read before you act.** `read` turns every state into the project's own terms. Show a word you don't know as it is.
4. **Then the actions.** `call` gives the action for a command, or nothing when this device can't: then there is no
   button. Prefer Home Assistant's own over the integration's, such as
   [`vacuum.clean_area`](https://www.home-assistant.io/actions/vacuum.clean_area/) over a brand's room command. Try each
   one once on the real device, with the owner's yes.
5. **Its words** go through `say`, so they are in [every language](../languages/README.md#for-whoever-changes-the-code). `humanize`
   does it for a state or an option that is a usual word.
6. **`roles`** name the entities it uses and how their IDs end. Home Assistant makes IDs in the language of its server, so
   what the integration calls an entity (`translation_key`) counts too, as if it were the end of an English ID, and a role
   may name a `deviceClass`. The report and the first draft of the settings find the entities by it. A role in the basics that does something is `whole`:
   only its exact name counts, never a setting of the device, and when two fit somebody is asked. `npm run reference` puts them into [settings.md](settings.md#entities-of-a-device-by-module).
7. **Add it to the list** in `index.ts`. `fits` says which integration it is for.
8. **Test it** in `test/unit/devices.test.mts`: the recorded states, and the words. The test there that asks every
   module the same questions about a device with only its main entity covers it by itself. Give the example home such a
   device if its screens look new.
9. **Document it:** the table above.

A module must:

- work when some of its entities are missing, and never throw on a state it hasn't seen,
- offer only what this device can do, so no button does nothing,
- give square metres, minutes and percent, whatever the device reports. Temperatures stay in Home Assistant's unit,
- contain no entity ID, room name or habit of one home, and no HTML.

**A fix or addition for a brand that is already there** goes into its module. Don't add checks for the brand anywhere
else. Two brands never share a file.

## Private, or a pull request

A module can be *private*, in the settings of one home, or part of this project, for every home.

| | Private module | Pull request |
|---|---|---|
| Where it is | In the home's settings, in Home Assistant | In `src/devices/`, for everybody to see |
| Works | As soon as it is saved | Once it is merged, released, and installed |
| Tested | With what every module must answer | Also with recorded states, on every later change |
| Kept working by | The home | The project |

Ask in this order. The first yes decides:

1. **Is it something else than a module?** What is only a name, a place, an entity or a level is a
   [setting](../AGENTS.md#1-decide-where-it-belongs). A [new kind of device](#a-new-kind-of-device), another look or a
   mistake in the cards needs a pull request: a private module can't do that.
2. **Would it be wrong, or mean nothing, in another home with the same device?** A device somebody built, a sensor put on
   an old machine, a template sensor, a habit like "done means ten minutes later": **private**.
3. **Does the owner not want it public?** **Private.** That needs no reason.
4. **Start private.** Even for a common word, program or integration, offer a pull request as a separate contribution.

| For example | |
|---|---|
| "My robot's dock says `wash_duster`" | Private override, then offer to share the translation |
| "The old dryer is only done when the drum is cool" | Private: [the thermometer](../config/townhouse/modules/old-dryer.js) is this home's idea |
| "My washer has a program the cards don't know" | Private override of the existing module |
| "Call the robot Dusty" | A setting |
| "Show my lawn mower" | A setting: [any other device](#any-other-device) |
| "Say when the cat's bowl is empty", for a feeder somebody built | Private: [its scale](../config/townhouse/modules/cat-feeder.js) says so only here |
| "Draw where the mower has been" | Pull request: a new kind of device |

If the owner wants to contribute, start private and try it before making the pull request. A module that
has met the real device is a better one.

**Not sure? Private.** It can go public later. What was public once can't be taken back.

**Nothing goes out without the owner's yes.** Show them what would be sent, all of it. A yes to a private module isn't one
to a pull request.

## Writing a private module

Private modules support `vacuum`, `appliance`, `player`, `film` and [`other`](#any-other-device).
Store the source under `modules` by ID and reference that ID from `devices[].module` or `films.module`.
Only administrators can change it. Home Assistant backups include the code.

**Review it before use.** Private code runs with the permissions of each viewer. All signed-in users can read it.
Keep credentials out of it. [Recovery mode](#when-it-fails) lets you bypass faulty modules.

The module says only what it does differently. This is
[a whole one](../config/townhouse/modules/old-dryer.js):

```js
/** @type {import('../../../src/devices/appliance/types.ts').PrivateApplianceModule} */
export default ({ base, numberOf }) => ({
  read(hass, dryer) {
    const state = base.read(hass, dryer);
    const cool = dryer.parameters?.find(p => p.id === 'cool')?.value ?? 105;
    const hot = (numberOf(hass, dryer.entities?.drum) ?? 0) > cool;
    return state.off && hot ? { ...state, off: false, says: 'Cooling down' } : state;
  },
});
```

- **`base`** is the project's module with the same ID, or the basics when there is none. Whatever the module leaves out
  comes from there. So a private `home-connect` with one function changes one thing about the project's. A player has no
  basics: a new one has to offer everything in [its contract](../src/devices/player/types.ts).
- **A device of the kind `other`** answers three questions: `read` says what it is doing, how that looks and its facts,
  `buttons` what can be pressed, and `call` what a button does. `read` gets a third thing, how the home writes a time: hand it on, `base.read(hass, device, when)`, or
  the times stay out. Buttons that are entities need no `call`: `base` presses the
  one that `entities` has under the ID of the button. [The cat feeder](../config/townhouse/modules/cat-feeder.js) is an example. A
  button that opens or starts something gets `confirm: true`. One that unlocks or disarms never shows.
- **What plays films** (`films.module`) can have a shelf of what there is to watch: `shelf` gives it, with pictures of about 240 × 360 (one in Home Assistant itself starts with `/`: the cards get its address signed and make a small copy, so it may be large), what was `begun` first, and `play` the call that starts
  one on the TV for films, or nothing while that can't be done. `app` is what a Cast player calls the app. For an app of the TV itself `open` says what comes before `play`, such as turning the TV on, and `inScript` what [a script in Home Assistant](../home-assistant/README.md#films) needs for the same. The contract is `FilmModule` in [types.ts](../src/devices/player/types.ts).
- **The helpers** are `HELPERS` in [registry.ts](../src/devices/registry.ts), such as `stateOf`, `numberOf`, `isMissing`,
  `wattsOf` for a power in watts whatever its unit, and `powerText` to write one. `silentFor` says for how many milliseconds an entity has said nothing, or `null`: with it
  a module knows which of its readings are too old. For the main entity `report_minutes` does that without code. The cards ask a module of the kind `other` again as
  time passes, and draw when its answer is another one. What is saved can't import anything: [modules that share code](#many-modules-that-share-code) are put together first.
- **Its words** show as it gives them, so write them in the language of the home. `humanize` knows the usual ones in the language of
  the page.
- **A start is sent once.** An app that turns everything down while it starts up needs `isWaking`: it gets what Home Assistant says about the failure, and
  answers `true` only if that surely started nothing. Then the cards try again for a minute and a half. With `has` the module can compare the ID of an item with what
  a player says it plays. Without it the cards go by the episode's number and the title. [Plex](../src/devices/player/plex.ts) has both.
- **Its lists are checked** before they are kept: `open`, `recent` and `search` of a player, and `shelf` of what plays films. An answer that is no list puts
  the module aside, like any other mistake. In a list, an item without a `title`, a `media_content_id` and a `media_content_type` as text is left out. A request
  that fails is tried again later.
- **What it may do** is in the contract of its kind, `types.ts`, and in what [a module must](#writing-a-module).

### Step by step

1. [Look at the device](#when-a-home-has-a-device-the-project-doesnt-know), and agree with the owner on what is missing.
2. **Choose its ID.** For a brand, what the project's module would be called: the integration's name. Then the settings
   stay as they are when it becomes a pull request.
3. **Put its entities into the settings of the device,** under names you choose: `"entities": {"drum": "sensor.…"}`. The
   code asks for them by that name. An entity ID in the code would not be watched, so the screen would stand still.
4. **Write it, test it, save it:**

   | With this repository | With ha-mcp only | By hand |
   |---|---|---|
   | `npm run settings -- pull` | Read the contract and applicable base implementation [in this release](../src/devices/) | Open `/home-cards` as an administrator, **Advanced** → **JSON editor** |
   | Write `config/local/modules/<id>.js`, and give the device `"module": "<id>"` | Write the code | **Add a module**, and write or paste the code |
   | With `CARDS_TEST_LOCAL=1`, `npm test` asks it what every module must answer, and draws every card with it | – | It checks the code when you save |
   | `npm run settings -- push` | Save it as below | **Save**, and then pick it as **Device module** of the device under **Devices** |

5. **Look at `/home-cards`.** It says which device uses the module, or why it isn't used.
6. **Try each action once** on the real device, with the owner's yes.

For ha-mcp, [read and back up the dashboard](setup.md#changing-it-later). This patch illustrates the first module only.
Use the actual device index, complete source and current hash. If `modules` exists, add only `/home_cards/modules/<id>`.
Adding the whole object again would replace other private modules.

```
ha_config_set_dashboard(url_path="home-cards", config_hash="…", patch=[
  {"op": "add", "path": "/home_cards/modules", "value": {"old-dryer": "export default ({ base }) => ({ … });"}},
  {"op": "add", "path": "/home_cards/devices/3/module", "value": "old-dryer"}])
```

**To change it,** start from what is in Home Assistant: `pull` first. Somebody may have changed it there. `push` keeps the
one it replaces in `config/local/backups/`. **To delete it,** take out the file, or empty its box on the page, and the
`module` of the device.

### Many modules that share code

The official way for a home with more than a few modules, or whose modules need the same code. It takes this repository. New in 3.1.0. Here
the modules are files that you write, and Home Assistant still gets each as one text. Homes with 2.32.0 or later can use them.

1. **Get what the home has, and start the folder:**

   ```
   npm run settings -- pull
   npm run settings -- init
   ```

   `init` makes `source/` with a sample, and a `.gitignore`. It never replaces a file, and works offline.
2. **Keep `config/local/` in a private Git repository of its own.** This repository ignores the folder, so they don't get in each other's way. It has the floor
   plan and the entity IDs of the home: never make it public.

   ```
   cd config/local
   git init
   git add .
   git commit -m "Our home"
   ```

3. **Write each module as `source/<id>.js`,** and what they share in a folder below, such as `source/shared/`. Move a module that is in `modules/` already to `source/`:

   ```js
   import { numberSet } from './shared/settings.js';

   export default ({ base, numberOf }) => ({ … });
   ```

   What is shared can't reach the helpers by itself: hand over what it needs, such as `numberOf`. Give the device its `"module": "<id>"` as for any other.
4. **Check the local draft and review the changes with the owner before pushing.**

   ```
   npm run settings -- check local
   npm run settings -- push
   ```

   Both first make `modules/<id>.js` of every source that a device, the film menu or an adapter contract asks for, with all it imports inside it.
   Unused generated files stay on disk and are omitted from outgoing settings. Handwritten modules stay in the document. Unused sources are named and skipped,
   so a draft does no harm. `npm test` with `CARDS_TEST_LOCAL=1` does the same, and checks the types in `source/`.
5. **Commit,** `source/` and `modules/` both. Then the history says what the home ran, and when.

```
config/local/
  .gitignore
  settings.json
  source/          what you write
    shared/
    mower.js
  modules/         what the home gets
    mower.js       made from source/mower.js
    old-dryer.js   without a source: written here
```

- **Change a module in `source/`,** never what was made of it. Its first lines say so, also in Home Assistant. When somebody changed it all the same, here or on the page
  `/home-cards`, `check` and `push` stop: take the change into `source/`, then delete the file in `modules/`.
- **To delete one,** take out its source, its file in `modules/` and the `module` of the device.
- **On another computer,** clone the private repository into `config/local/`, then `pull`. Get the newest commits before you push: an older source would bring back
  an older module.
- **One module is for a kind of device,** not for each. Ten chargers of one brand share it, each with its own `entities` and [`parameters`](#optional-contracts).
- **One that would help other homes** belongs [in the project](#private-or-a-pull-request).

### Optional contracts

See the [townhouse](../config/townhouse/settings.json) and its [dryer](../config/townhouse/modules/old-dryer.js).
New in 2.32.0. `home.adapters` describes private code by `id` and `kind`. An optional `base` names a built-in of the same kind.
A distinct private ID lets another machine keep using the original implementation. Existing source strings work without a contract.

List private entity roles with `id`, `domain` and optional `required`. For appliances, robots and generic devices,
declare numeric `parameters` by ID with optional `min` and `max`. Each device supplies its own list of ID and value pairs.
By hand, both are under **Settings → General → Modules** once the home has a private module.
The module should supply defaults for omitted parameters. The editor checks required roles and numeric bounds.

### When it fails

Only referenced modules load. A pending import times out after five seconds. To repair blocking code, reload the
settings dashboard with `?disable_home_modules=1` before any fragment. This skips private code. Fix the source,
save and remove the query parameter before trying the device. The browser cannot interrupt a synchronous loop.
A failed command builder cancels its call. A failed aggregate cannot establish that all is quiet.


A module that doesn't run, throws, or answers in another form than `base` is put aside as a whole, and its devices work as
without it. `/home-cards` and the browser's console say why. It gets another chance when the settings change or the page
is loaded again.

Overriding a function with a value such as `null` also puts the module aside. To keep a function from the base,
leave its name out. Players without a base lose their library if the module fails. When an asynchronous request fails,
the caller receives the error. The cards never repeat the same command through the base.

After an update of the cards, look at `/home-cards`, or opt into [local checks](development.md#tests) with your own home in `config/local/`. The names of
the helpers stay, and so does what a module is given. `base` may learn more.

## Making a pull request

From a private module it is a short way:

1. **Move it** to `src/devices/<kind>/<integration>.ts`, with the import of `general` in place of `base`. Add `name`,
   `fits` and `roles`, and take the steps of [Writing a module](#writing-a-module): its test with recorded states, its line
   in the table above. A fix goes into the module that is there.
2. **Take the home out of it:** no entity IDs, names, serial numbers, pictures, positions, addresses or tokens, in the
   code, the test, the text or the commit messages. Read the whole diff for that alone.
3. **One device or one fix for each.** `npm test` passes.
4. **Say in its text** which device and integration, which states you saw and which you only read about, and which
   actions you tried on the real one.
5. **Show the owner, and wait for their yes.** Then send it: from a fork, on a branch of its own, to `main`. GitHub runs the
   tests on it. Who may push to this repository follows [AGENTS.md](../AGENTS.md#6-commit-release-and-touch-home-assistant).
6. **Once the home has the version with it, delete the private module.** A private one wins over the project's with the
   same ID, so the home would keep the old one. `/home-cards` reminds you. The `module` of the device stays.

## A new kind of device

First try whether [any other device](#any-other-device) is enough, with a private module if need be. A new kind is for what that
can't do: a screen or a drawing of its own, or a device that several homes have written the same module for.

Ask first what the owner wants to see and do with it, and on which screen. Start from Home Assistant's own entity type for it, if there is one. Then build in this order: what every device
of that kind offers, the basics for any brand, the module for this brand, the part of the screen, its place on the
cards. The owner agrees to the first and last before you write the rest.

It touches: a folder in `src/devices/`, the kind in `src/home/settings.ts`, `src/features/setup/inventory.ts` so that
the report finds it, a feature for its screen, and the cards that show it.
