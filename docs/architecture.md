# How the code is organised

For project changes, start with [AGENTS.md](../AGENTS.md). For a single home, use the
[customization workflow](setup.md#customize-an-installed-home).

[Import rules](#folders-and-imports) · [Card lifecycle](#inside-a-card) · [Templates](#drawing) · [Shared styles](#how-it-looks) ·
[Existing helpers](#it-probably-exists-already) · [Adding a feature](#how-to-add-something) · [Known exceptions](#known-exceptions)

## From settings to screen

1. The [settings dashboard](../config/README.md#where-it-lives) stores one document under `home_cards`.
2. `home/store.ts` loads that document once per page, follows changes and caches it so the next page draws at
   once. A home with private modules draws from that copy only when Home Assistant doesn't answer or its settings have a mistake.
   It also says which language the page speaks: the home's, or that of whoever is signed in.
3. `home/settings.ts` says what they may contain. `home/defaults.ts` shares numeric defaults between the editor and the cards. `home/home.ts` checks them and works out the *home*: one object with
   the rooms, devices, buttons and floors.
4. `ui/base-card.ts` hands the home to each card as `this.home`, and starts the card over when it changes. Without a
   home, it says what is missing.
5. The card asks `devices/` what the devices do, puts `features/` on the screen, and sends commands to Home Assistant.

All of it is one file, `dist/home-cards.js`, the same for every home. No home is ever built into it.

## Folders and imports

| Folder | Holds |
|---|---|
| `src/core/` | Reading Home Assistant's states and calling its actions, numbers, units, text, time, and the texts in the language of the page. Knows no home and no brand |
| `src/home/` | The settings: what they may contain, where they live, and the home worked out from them |
| `src/ui/` | The base card and what is drawn everywhere: level bar, buttons, colours, styles. Knows no device |
| `src/devices/<kind>/` | How a kind of device behaves, with [a module for each integration](devices.md#writing-a-module) |
| `src/features/<feature>/` | What people use in any home: lights, climate, covers, the alarm, cleaning, laundry, music, films, idle photos, energy, warnings, health, the floor plan, setup |
| `src/cards/<card>/` | The Lovelace cards: layout, taps, and which features are on the screen |
| `languages/` | Every text in every language but English, [a file each](../languages/README.md) |
| `config/` | Example homes, your own one, and the code that reads them |
| `home-assistant/` | [Blueprints](../home-assistant/README.md) for what has to happen when no card is open |
| `tools/` | Building, releasing, the report, the plan preview, the settings in and out of Home Assistant |
| `test/` | Fixtures, snapshots, and behaviour and unit tests |

In `src/`, a folder may import the ones above it in this table, never the ones below. Two kinds of device don't import
each other, two features don't, and two cards don't: a card puts them together. `test/structure.mts` checks this on
every test run, along with brand names and written-out commands to devices outside `devices/`, cards registered elsewhere, HTML that isn't [in a template](#drawing), files over
400 lines and lines over 160 characters.

A device kind with little to know is one file, such as `devices/cover.ts`. The same boundary applies to these files.
Cards pass choices such as brightness in percent, white in kelvin or a player action to typed command builders.
Only devices translate these into service names and payloads. `devices/action.ts` resolves the command and confirmation key for a home’s buttons.
The structure test reads TypeScript syntax to enforce layer boundaries, including type and lazy imports.
It checks eager runtime imports and re-exports for cycles.

The shared device contracts are in `devices/facts.ts` and what no machine may be sent is in `devices/strays.ts`.
`home/modules.ts` loads private modules for each resolved configuration. The store binds that registry to
the resolved home and its devices with a symbol. Object spreads preserve the binding, including film setup
copies, while JSON serialization omits it. `devices/registry.ts` resolves the implementation from the
requesting device or film setup. Only the store still displaying that configuration handles failure notifications.
A device read from plain settings or from JSON has no binding and gets the basics without a word, so take devices from
`this.home`. Settings that aren't saved yet become a home with `draftHome` in `features/setup/`, which uses the modules that run now.

The settings store assigns sequence numbers to reads, queues writes and isolates listeners. One faulty
card must leave its siblings able to start. The browser keeps a copy per viewer when Home Assistant supplies a user ID.
`home/watch.ts` owns the settings event subscription. It retries failed subscriptions with backoff,
refreshes after reconnect or visibility restoration and disposes the previous listener on connection replacement.
A viewer change invalidates private caches and drafts, even between configuring a card and mounting it.
A settings refresh by the same viewer preserves compatible drafts and checks edited values against their original version.
A newer device request supersedes pending commands from its predecessor. Check the operation again after awaiting a response.
The map keeps at most a week of local weather observations and the starting condition, even without recorder history.

## Inside a card

| File | Does | Doesn't |
|---|---|---|
| `index.ts` | Registers the element with `defineCard`, ties the rest together | Leave that to a feature |
| `model.ts` | Turns states into what the card shows | Draw |
| `view.ts` | Turns the model into [templates](#drawing) | Call Home Assistant |
| `styles.ts` | CSS | |
| `actions.ts` (Home Map) | Decides what a tap does | Draw |
| `*-part.ts` (Home Map) | One part of the screen, with its own state, taps and drawing | Change another part's state. It asks that part, through `card` |

Cards extend `BaseCard` in `src/ui/base-card.ts`. A card that other cards show too, such as Movie night on the Home Map, lives in its
feature, and its folder in `cards/` only registers it. The Fancy cards are small: one file each. In the Home Map, start
at `model.ts` for what the map shows and when it redraws, and at `actions.ts` for where a tap goes.

What goes wrong most often:

- **The signature** must include every entity the card shows, with its attributes. Devices know theirs: `watches`. An
  entity that isn't in the signature freezes on the screen. The Home Map gets its light dependencies from
  `watchedLights` in the lights feature, using the same rows as the open list. The device's `lightTree` traversal
  supplies both the bulbs for brightness and every group whose membership can change.
- **The signature is worked out again only when something that it read is different** (`core/reads.ts`), or after five seconds. It is noted what
  `signature` reads through its `hass` or `this.hass`. What else it depends on, such as an open page or a photo, needs `redraw()` when it changes.
  Leave out what changes all the time and hardly shows: `quietUpdate` can write that on the page.
- **Missing isn't zero.** Use `isMissing` and `numberOf`, and show "–" or nothing.
- **There may be none, one or several** of each device. Loop over `devicesOf(home, kind)`. Name them once there are two.
- **Texts** go through `say`, when they are drawn and not before. [How](../languages/README.md#for-whoever-changes-the-code).
- **Longer text.** Another language needs more room than English, and Android makes the text larger, and no box. Let words wrap
  (`flex-wrap`, `min-width:min-content`), and give what holds text a smallest height, not a fixed one. `largerText` in
  `test/behavior/common.mts` shows a card that way, the scenario `crowded` of the Home Map has a house that is hard to fit on a phone, and
  `test/languages.mts` finds what doesn't fit in another language.
- **Units.** Sensors are already in Home Assistant's unit. Compare and colour in °C with `celsius`, and write areas and
  times with `areaText` and `timeText`.
- **Say that something worked only when Home Assistant accepted it:** `card.report(card.call(…), 'Done')`. It accepts a command for a robot that then does
  nothing, so say that it was asked.
- **A button says by itself what it is for.** Whoever hears a list of buttons doesn't hear the row: "More about Front door", not "More". `heardNames` in
  `features/device-list/rows.ts` tells two of a name apart by their room. What is written on the button is a part of that name.
- **Name a room by its ID,** never by its light or its name: two rooms may share either.
- **Climate history.** Each view keeps at most one completed week and month per set of entities for an hour.
  `features/climate/earlier.ts` shares pending queries for the same period and entities on the same
  connection, account and privilege level, when they begin within a minute of each other. Closing the last consumer stops further batches. Changing viewer,
  connection, entities or home discards the cached results. The last day still
  refreshes independently. See the [performance check](development.md#performance).
- **Late answers.** Use one `HistoryRequest` per history stream and a `ForecastFeed` for weather. Cancel requests and
  close subscriptions in `stop()`. An answer for the old settings must never reach the new view.
  Settings, live states and weather use `stopSubscription` to handle an unsubscribe reply after the server has retired the subscription.
  Mounted maps share a forecast only for the same connection, known viewer, privileges, weather entity and
  forecast type. A new map receives the latest forecast. The last map to leave drops the data and cancels
  the subscription and any scheduled retry. Anonymous maps have separate subscriptions.
- **What moves on its own on the plan** gets a drawing for itself, or is a small box over the plan (`plan-view.ts`). Firefox paints a
  whole SVG again, on the processor, for every frame in which something in it moves: in the plan's own drawing, one glowing
  radiator kept a processor core busy. Animate `transform` and `opacity`, which the graphics card does. The furniture has a drawing for
  itself for the same reason: it holds still, and the light below it fades.
- **For whoever asks for less motion** `stillCss` stops every animation of a card, so a new one needs no rule for it. What it says has to show without it.
  The device may ask, or the screen's own switch, which gives its cards the attribute `still`. Code that moves something asks `still(el)` in `ui/still.ts`
  for both. A card for a fixed screen (`fixedScreen`) doesn't go by the switch.
- **What moves without an end** moves in steps on one beat (`ui/beat.ts`), never smoothly: a test looks for that. Browsers draw the whole screen
  again when anything on it is a step further, with the blur behind every card. One smooth glow made a wall panel draw 60 times a second,
  where the clouds need four. A glow (`breath`, `breathing`) works out how slow it has to be: no step may change it by a whole one of the
  screen's 256 levels of brightness, and then it looks as if it were drawn for every frame. Two or three levels at once do show. What travels goes
  less than a pixel a step. A base card puts whatever begins on the beat.
- **Don't let a length grow or shrink by itself,** such as a `width` with a transition of a second. Every frame of that is laid out and
  painted on the processor. Let it jump, or scale it with `transform`.
- **Large canvases** are freed by hand (`discard` in `outside/picture.ts`). Browsers take their time, and the pictures of a stormy hour can fill
  a gigabyte.
- **Private modules** rely on `HELPERS` in `devices/registry.ts` and on each kind's `types.ts`. Add to them. A change that
  breaks what homes have written needs a way over, like a setting.
- **Unlocking** opens Home Assistant's own dialog (`canLock` in `ha.ts`). No card unlocks a door with a tap.
- **Music:** hosts import `features/music/music.ts`. Files inside `features/music/` import each other directly, to avoid
  circles. Each player view keeps recent music for five minutes. Matching panels share pending reads by
  viewer, privileges, connection, player and module. Closing the last panel retires its read. The library
  window owns its folder cache and search text and clears both on a change of owner or permanent removal.

## Drawing

A view gives a template, by [lit-html](https://lit.dev/docs/libraries/standalone-templates/). A card returns its template from `render`, and
the base card draws it. A part of the Home Map draws in its own places on the page, with `card.fill`. What fills in a template is text, so a
name can't become HTML. Drawn again, only what is different from the last drawing changes on the page.

| For | Write |
|---|---|
| A text, an attribute | `<b title=${name}>${name}</b>` |
| A list, something that isn't always there | ``${rooms.map((room) => html`…`)}``, ``${on ? html`…` : ''}`` |
| An attribute that isn't always there | `?disabled=${off}`, `title=${text \|\| nothing}` |
| Attributes that a view is given | `<button ${attributes(tap)}>`. A string is left out there, and nobody is told: the button does nothing |
| What is inside an `<svg>` | `` svg`<circle …></circle>` ``. With `html` it is there and doesn't show |
| A drawing without a name in it that never changes: furniture, the player's icons | A string, in `raw(drawing)`, or `rawSvg(part)` inside an `<svg>` |
| A text with a link or a button in it | `sayParts('Read {guide}.', { guide: link })` |
| A choice of a `<select>` | `optionHtml` in `ui/option.ts` |
| What somebody types, picks or drags | `.value=${live(text)}`, `style=${live(look)}`, and for a text `<b .textContent=${live(text)}></b>` |
| A card inside another one | The element itself: `${this.movie}` |
| A colour that changes | A property that the styles use: `style="--c:${colour}"` |

The page stays between two drawings, and that has consequences:

- **Listeners** go on the card's root, once. One that is added after each drawing is there twice after the second.
- **A finger or a key** changes the page without a drawing. `live` compares a value with the page, and not with the last drawing: a bar whose
  drag is cancelled goes back.
- **Never write by hand where a template fills something in.** The next drawing fails. What changes every second, such as the time of a song,
  is empty in the template, and is filled in after each drawing.
- **Pages that take turns** are kept with `cache(…)`, as on the room panel, so that one that comes back isn't built anew. What is the same behind all of
  them stands outside it: a weather sky takes longer to paint than any page. Photos stay outside too, or they would be kept in memory.
- **Another room in the same place:** its bar would slide there from the level of the room before. `keyed(room.id, …)` starts over.
- **Spaces.** A line break between two parts of a template is a space where they stand in a line, and `:empty` isn't true with one inside. In
  flex and grid boxes and between blocks it is nothing. The snapshots leave spaces between elements out, so they don't notice.
- **Comments** on the page are lit-html's marks. `lastChild` may be one.

The plan of the Home Map is drawn once. `map-part.ts`, `badges.ts` and `robot-part.ts` then change only what is different on it.

## How it looks

Every page is made of the same few parts. A card says which part it needs and gives it a place. It never gives it a colour, a corner or a size of
text of its own: then two buttons would look like two different things.

| Part | Where | What it is for |
|---|---|---|
| Card | `CARD`, `cardCss` in `ui/styles.ts` | One dark frosted glass with one corner and one edge: a panel's cards, sheets, windows, the tiles of the rooms. A card has no other card in it, only lines |
| Section | `sectionHtml`, `sectionCss` in `ui/section.ts` | One function on a card or a sheet, with a title where it doesn't speak for itself. The line and the space between two of them are its own, so they are always the same |
| Button | `buttonCss` in `ui/button.ts` | `.btn`, and with it `.go` for what most people came for (one on a card), `.quiet` for a text link or a flatter key on a player, `.round` for a symbol alone, `.tile` and `.wide` for a symbol above or beside the name |
| Selector | `selectorCss` in `ui/selector.ts` | `.pick`: one of several is picked. Tabs, floors, robots, modes, periods, speakers, filters. `.small` beside something that matters more. For many choices a `<select>`, which needs no class. What *does* something is a button, also when several stand in a row |
| Level | `ui/level-bar.ts` | A row to drag along, filled up to the level. With `cardLevelCss` a whole card is one. With a `scale`, such as the colour wheel, it shows all of it, and a ring where it is |
| On, picked, running, warning | `TINT`, `stateCss` in `ui/styles.ts` | Always the same dark tint with an edge and words in the colour (`--c`) of what it is about: blue, a lamp's own, orange for heat, red for danger |

- **The shape says what can be tapped.** A button, a selector, a list to open and a level have no corners (`ROUND`). A button that is larger than most
  (`.tile`, `.wide`, `.large`) is squared off a little, just inside the corner of a card. A field to type in is dark and has corners.
- **An action catches the light at the top.** Buttons and drop-downs use the same slate face (`FACE`). A choice or a level sits in a dark
  track (`RAIL`). The selected option has the same edge and tint as an active button. The sky blue fill is for the main action or play.
- **A level fills to its exact value**, including the first few percent. Its lower edge turns up inside the rounded end of the row.
- **The home's buttons stand on the page,** each on its own, without a card below them. A page uses `LOOSE` to blur what shows through them. They fill all of their place, on the map as on the wall panel.
- **Sizes** are `px(n)`: one pixel at the scale of the page (`--s`), so everything keeps its proportions on a phone, a large screen and a wall panel. Text
  has the sizes in `TYPE`, and no others.
- **Colours that say something stay as they are:** on the plan a lamp that is on is a disc in its own colour, and a picked room's label keeps the
  colour of its reading. Appliances and robots have their drawings.
- **The Home Map makes its glass darker** the brighter it is outside. Firefox gets no blur, and nearly solid glass. So does a card with
  [`glass: plain`](cards.md#slow-screens), which turns on the same rules (`withoutBlur`). Write a blur with `frost`, or it stays there.
- **The small cards** use the same buttons and keep the dashboard's theme for their surfaces, text and border radius.

Two checks in `test/behavior/` hold on to it: `sameParts` in `parts.mts` fails when something to tap isn't one of these parts, when it has corners, or
when a part looks different from the others on its screen, and `readable` in `readable.mts` when a word doesn't stand out from what is behind it.

## It probably exists already

| You need to | Use |
|---|---|
| Find the speaker to show | `playerNow` in `devices/player/` |
| Find rooms and devices | `this.home`, `devicesOf`, `devicesIn`, `mainPlayer`, `actionsOn`, `floorOf` in `home/home.ts` |
| Know which lights a room or the home has, and which go with a room's power button | `lightRow`, `lightRows`, `lampsOf` in `devices/light/room-lights.ts` |
| Make a home of settings that aren't saved yet, for a preview | `draftHome` in `features/setup/draft-home.ts` |
| Read a state, number or attribute | `stateOf`, `numberOf`, `attrOf`, `isMissing` in `core/ha.ts` |
| Read a room's temperature and humidity, or the outside | `roomReadings`, `outsideReading` in `home/rooms.ts` |
| Know what a robot or appliance does, in words | `readVacuum`, `readAppliance`, `noteOf`, `timeLeft` in `devices/` |
| Know what can be asked of an appliance now, and what its button sends | `offerOf` in `devices/appliance/`. Ask again at the tap |
| Show, read or command a device without a kind of its own | `readOther`, `buttonsOf`, `callOf`, `troubleOf` in `devices/other/` |
| Tell a car or an electric bike from what belongs to a room | `isVehicle` in `devices/vehicle.ts`. Give it the hidden entities too |
| Keep a command from another machine's button, or from one that restarts the device | `isStray` and `otherMachine` in `devices/strays.ts`. For an appliance ask `offerOf`, `commandOf` and `choicesOf`, which do it |
| Get everything Home Assistant has of a device, hidden entities too | `factsOf` in `devices/facts.ts` |
| Know whether everything that guards the home is closed and answers | `isCalm` in `features/warnings/warnings.ts` |
| Count what guards the home, or know whether one of these devices is at rest | `guards`, `isAtRest` in `features/warnings/guards.ts` |
| List warnings by how urgent they are | `byUrgency` in `features/warnings/warnings.ts`. One about something that doesn't answer is `silent` |
| List devices of any kind, each with its name, its facts, its buttons and what can be set on it | `deviceSections` in `features/device-list/rows.ts`, by room `devicesHtml` in `list.ts`. `DeviceControls` in `actions.ts` does what a tap on a row says |
| Let a home set something on a device of no kind | `controlsOf`, `setCall` in `devices/other/controls.ts` |
| Say when something was or will be | `momentText` in `core/time.ts` |
| Show photos over a screen that nobody uses | `RestingPhotos` in `features/photos/resting.ts`. The card says which photos and whether it may rest: `mayRest` there, `needsLook` in `features/warnings/warnings.ts` |
| Say what it is like outside, with its icon | `outsideNow` in `devices/weather.ts` |
| Write the time large | `clockHtml` in `ui/clock.ts` |
| Start a film on the TV, which may be off | `starter` in `features/films/starter.ts`, one for the page. The module says what comes first (`open`) and what starts it (`play`). A home may have a script for it: `scriptStart` in `devices/player/film.ts` tells it what to do, and `inScript` of the module what only the module knows |
| Have the posters before the menu opens | `readyShelf` in `features/films/shelf.ts`, with the clock of a card. `posters.ts` there keeps small copies in the browser |
| Hear of entities without a card on the page | `LiveStates` in `core/live-states.ts` |
| Ask for what may be refused, without Home Assistant saying so | `tryService` in `core/ha.ts` |
| Know which film is on, or why none is | `readFilm` in `devices/player/film.ts`, `canDo` in `player.ts` for what a player can do. `filmPlayers` are all that say something about it |
| Ask Home Assistant for a list once, drop an answer that comes too late, and ask again when it is old | `KeptList` in `core/kept-list.ts` |
| Look into a player's library | `askLibrary` in `devices/player/library.ts` |
| Read what Home Assistant's media browser answers | `mediaItems` in `core/media.ts` |
| Know which devices belong on Security or Energy | `tabOf`, `devicesOn` in `home/home.ts` |
| Know how power flows in the home | `flowsOf` in `devices/other/` for the readings of a device, in one direction for every home, and `energyNow` in `features/energy/now.ts` for what they say together |
| Read a power in any unit, or write one | `wattsOf`, `powerText` in `core/power.ts` |
| Say how a lock, a detector or a cover is, with its icon, and what a cover is called | `readLock`, `detectorsOf`, `dangerOf`, `coverLook`, `coverName` in `devices/` |
| Know what a hot tub is doing, or was | `readHeater` in `devices/heater/heater.ts`, `recordedSpells` and `spellsBetween` in `phase.ts`. [Its automation](../home-assistant/README.md#what-a-hot-tub-is-doing) works it out |
| Open, stop and close a cover, and show how far it is open | `coverCommands` in `devices/cover.ts`, `openBarHtml` in `ui/open-bar.ts` |
| Show and set a room's wake-up alarm, or know when it rings next | `AlarmControl`, `nextRing` in `features/alarm/alarm.ts` |
| Know the day of the week and the time where the home is | `weekMoment` in `core/time.ts` |
| Draw an appliance or a robot | `applianceSvg`, `runningBadge` in `devices/appliance/`, `drawing.ts` in `devices/vacuum/` |
| Command a robot | `VacuumControl` |
| Command any other device: `card.call(...lightCall(ids, look))` | `switchLights`, `lightCall`, `sceneCall`, `coverCall`, `coverButtonCall`, `modeCall`, `lockCall`, and `playerCall` with those beside it, each in the folder or file of its kind in `devices/` |
| Call an action and say how it went | `card.call`, `card.report`, `card.toast` in `ui/base-card.ts` |
| Change the home's settings from a card | `homeStore.change` in `home/store.ts` |
| Let somebody put a list in the settings in order | `sortHandle`, `data-sorts`, and the command `sort` in `features/setup/sorting.ts`. No buttons for up and down |
| Offer something new under **Add** in the settings | `ADDS` in `features/setup/page/add.ts` |
| Put parts of the settings page in the order in which a narrow page shows them | `Order` in `features/setup/page/order.ts`. Never move them with `order` alone: the keyboard follows the page |
| Compose the settings report and search the directory of tools | `FirstPage` in `features/setup/page/first-page.ts`, `tasksHtml` in `tasks.ts`, and `searchHome` in `search.ts` for the names in a home |
| Show the plan of the Home Map in the settings, or what a change would look like | `pictureHtml`, `roomPicture`, `comparison` in `features/setup/preview.ts`. The Home Map draws it: `PlanPreview` in `cards/floorplan-panel/preview.ts`, which can't call Home Assistant |
| Keep changes from one page of the settings to the next until they are saved | `pending` and `stage` in `features/setup/page/editing.ts` |
| Group settings fields and match their names in directory search | `features/setup/topics.ts`. Review and error links use `page/reveal.ts` |
| Make a form for a part of the settings | `DraftForm` in `features/setup/form.ts`, or `ListForm` in `list-form.ts` for a list, and a line in `page/tasks.ts`. Its `fields.html('rooms/kitchen')` draws a field for each setting there, from the rules in `home/settings.ts` and the labels in `features/setup/fields/` |
| Let somebody pick devices, buttons or modules of the home | A rule with `idOf('device')` in `home/settings.ts`. `optionsOf` in `features/setup/fields/choices.ts` has what there is, and `lists.ts` there draws a list of them in its order |
| Know what a first version of the settings leaves to somebody, or put an answer in it | `Issue` in `features/setup/first/issues.ts`, `itemsOf` and `answered` in `answers.ts` there. Whether one is open, left for later or decided says `statusOf` in `first-version.ts`, and nothing else. `questionOf` makes a line of text of an issue. Never read one back out of its text |
| Give something an ID from its name, which it keeps | `idFrom`, `withIds` in `features/setup/draft.ts` |
| Let somebody pick an entity or an icon | `Fields.entity` in `features/setup/fields/fields.ts`, `picker.ts` there |
| Read or change one place in the settings by its path, or say in words what it is | `valueAt`, `withValue`, `withoutItem`, `knownAt` in `features/setup/fields/paths.ts`, `placeName`, `changedPlaces` in `words.ts` |
| Take a room out of the settings, with all that names it, or a device or button out of the collections | `withoutRoom`, `withoutInCollections` in `features/setup/take-out.ts` |
| Say where in the settings an entity is, or put another in its place | `placeOf`, `pathsOf`, `replaceEntity`, `ignoredOf`, and `withReplaced` for what goes with it, in `features/setup/places.ts`, `candidates` in `replace-form.ts` |
| Put another machine in the place of a device, or see whether a device has parts of two | `candidatesFor`, `replacedBy`, `mixedIn` in `features/setup/replace-device.ts`. `DeviceSwap` in `device-swap.ts` shows it |
| Say why the cards have no kind for a device, what it can be added as, and whether the map has no place for one | `whyNot`, `asOther`, `moreOf`, `isNowhere` in `features/setup/left-out.ts`. The report, the first draft and the search share them |
| Find a device to add by any word about it | `DeviceFinder`, `offersOf` in `features/setup/device-finder.ts` |
| Write what an LLM is told | `changeRequest`, `tabRequest`, `deviceRequest` in `features/setup/page/llm.ts`, and `requestAbout` in `ask-device.ts` for one device |
| Ask Home Assistant which automations, scripts or scenes use an entity or a device | `relatedTo` in `features/setup/related.ts` |
| Find or make dashboards with the cards, or see whether an automation uses a helper | `cardPlaces`, `makeDashboard`, `removeDashboard` in `features/setup/dashboards.ts`, `checkExtras` in `extras.ts` |
| Pick a lamp or device on a small plan, or from a list | `marksOf`, `marksSvg`, `markListHtml`, `closeTo` in `features/setup/plan/marks.ts` |
| Let somebody drag something on the plan in the settings | A `Handle` in a `Mode` (`features/setup/plan/`), with what moves along in `shapes.ts`, and the size and the turn of furniture in `piece.ts` |
| Work out how a robot's map lies on the plan | `fitMatrix` in `devices/vacuum/fit.ts` |
| Say what is about to be saved, and why it wasn't | `changesHtml`, `Refusal` in `features/setup/page/review.ts` |
| Compare two versions of the settings, or put together what two people changed, or take back one change | `differences`, `merge`, `revert` in `features/setup/merge.ts` |
| Run one of the home's buttons | `runAction` in `features/actions/actions.ts` |
| Lock a door | `lockDoor` in `features/device-list/actions.ts` |
| Say in a header what goes on in the home | `homeFacts` in `features/warnings/facts.ts` |
| Draw a light bulb, or a room as a tile | `ui/bulb.ts`, `features/lights/tile.ts` |
| Show the new value until Home Assistant confirms it | `Pending`: `value` for one control, `expect` and `over` for all that reads the device. `AtOnce` in `features/at-once/at-once.ts` does it for each command a card sends, from what `lightsAfter` and `modeAfter` in `devices/` say of it |
| Count a tap of a finger that rolls | `bindSureTaps` in `ui/sure-tap.ts` |
| Ask for a second tap | `ConfirmTap` with the card's root, so that any other tap cancels it, and `twoTapName` and `armedAttributes` for the button, which must not change its size. A button that may do something else by the second tap goes through `go`, with what it means now, and through `settle` at every drawing. For a command that is `lineOf` in `devices/facts.ts`. The rest is in `ui/confirm-tap.ts` |
| Send a robot through the whole home, or name every room behind a zone | `VacuumControl.everywhere`, `everywhereText`, `cleanRoomText`, `roomsBehind` in `devices/vacuum/` |
| React to a long press | `bindHold` |
| Set brightness, warmth or colour | `ui/level-bar.ts`, `devices/light/brightness.ts` |
| Know the bulbs of a lamp by short names, or the white or colour that some lights share | `bulbsOf`, `lookOf` in `features/lights/adjusted.ts` |
| Read, show and set a thermostat | `readThermostat`, `features/climate/dial.ts`, `ThermostatTargets` |
| Draw a lamp on the plan, know where its light comes from, and what each of its bulbs does | `lampPath` and `lampShapes` in `features/floorplan/lamp-shape.ts`, `beam.ts` there for spotlights, `bulbStates` in `devices/light/lamps.ts` |
| Light the floor from something upright: the sky in a window, a wall in the sun | `litBy` in `features/floorplan/faces.ts` |
| Fill a room with what its walls throw back, and the rooms beside it a little | `carried`, `fillOf` in `features/floorplan/bounce.ts` |
| Draw a TV on the plan, with its light | `features/floorplan/tv.ts` |
| Draw a curtain or a blind on the plan, as far as it is open, also while it moves | `drawCloth` in `features/floorplan/curtain.ts`, `coverTravel` in `devices/cover.ts` |
| Know what it is like outside, as numbers: clouds, rain, snow, wind in m/s, and what is on its way | `readOutside` in `features/floorplan/outside/outside.ts` |
| Paint the weather behind a plan, or the shadow around a home | `sceneOf`, `Backdrop`, `paintGround`, `paintLying` in `features/floorplan/outside/` |
| Know which way north, the wind or the sun is on the screen | `wayTo` in `features/floorplan/outside/place.ts` |
| Colour a page like the sky | `pageSky`, `skyHtml` and `skyColours` in `ui/sky.ts`, `ribbons` in `ui/ribbons.ts` |
| Show live weather on a card without a plan | `PageWeather` and `pageWeatherCss` in `features/floorplan/outside/page-weather.ts`. Draw on start and after rendering, stop with the card |
| Mix two colours, or make one lighter or paler | `blend`, `graded` in `ui/blend.ts` |
| Draw furniture, or a new piece of it | `furnitureSvg` in `features/floorplan/furniture/`, with `pen.ts` there: `rect`, `rounded`, `row`, `grain` |
| Say how bright some lights are together | `brightnessPct` in `devices/light/lights.ts` |
| Count or switch a room's lamps | `lampState`, `roomLights`, `lightTargets` in `devices/light/lamps.ts`, `allLightsOff`, and `toggleRoom`, `toggleTile` in `features/lights/` |
| Show a room's lights and scenes, and make them work | `roomMainHtml` for the bar with the scenes below it and `eachLampHtml` in `features/lights/room.ts`, `LightControls`, `SceneList` |
| Show every room's light as a bar, and make it work | `features/lights/rooms.ts`, `RoomControls`. The standalone page is in `cards/lights-panel/` |
| Know what needs attention in the home | `HealthWatch` in `features/health/watch.ts` |
| Run a request or a subscription once for all who want the same at that moment | `SharedWork` in `core/shared-work.ts`, with `sharedBy` for one of each connection or module. The key says for whom: put the viewer in it (`viewerScope`) |
| Let what is picked last on a player win over a start that takes longer | `send` and `takeTurn` in `features/music/turns.ts` |
| Say a text that leaves the home without the home's own words | `saidPlainly` in `core/say.ts` |
| Know whether a player shows what was started | `isSame` in `features/films/same-film.ts` |
| Know how a command went: accepted, refused, forbidden, or unknown because no answer came or something failed on the way | `tryService` in `core/ha.ts`. What is unknown is never sent again by itself |
| Know whether the order of names in the settings is on the screen | `isOrdered` in `home/order.ts` |
| Say where something is in the settings without a name that somebody wrote | `plainPath`, `problemLine` in `features/setup/plain-path.ts` |
| Load history or a forecast | `HistoryRequest`, `ForecastFeed`, `daysOf` for the days of a forecast by the hour, and `ClimateHistory` for a day, week or month of the rooms' sensors and thermostats |
| Read official weather warnings | `weatherAlerts` in `devices/weather-alerts.ts` |
| Load the averages of hours long past, or what something was at some times | `hourlyAverages`, `statesAt` in `core/history.ts` |
| Add what is new to a history that is loaded already | `joined` in `core/history.ts` |
| Know what a thermostat aimed for and did over a day | `spellsOf`, `withTarget` in `devices/climate/spells.ts` |
| Average what a sensor said over a day | `averages` in `features/climate/history.ts` |
| Draw a sensor's day, a room's climate, or every room's day | `chart.ts`, `room.ts` and `rooms.ts` in `features/climate/` |
| Read such a chart under the mouse or a finger | `ChartReader` in `features/climate/chart-reader.ts` |
| Show a time, a duration, a date or an area | `timeText`, `durationText`, `dateText`, `areaText` |
| Know when days begin where the home is | `midnights` in `core/time.ts` |
| Colour a temperature or a humidity | `tempColor`, `humidityColor` in `ui/colors.ts` |
| Draw a card, or a part of it | `html` and what goes with it in `ui/html.ts`. [How to write a template](#drawing) |
| Put a text on the screen, with a name or a number in it, or several names | `say`, `sayCount`, `sayList` in `core/say.ts` |
| Turn a code into words, or make an address safe in a style | `humanize`, `cssUrl` in `core/text.ts` |
| Show a picture from Home Assistant | `pictureUrl` in `core/ha.ts`, or `signedUrl` in `core/signed.ts` for one that only who is signed in may see |
| Copy a text for somebody, also over http | `copyText` in `ui/clipboard.ts` |
| Keep an open page from loading newer cards while something is unsaved | `unsaved` of the card. `ui/self-update.ts` does the rest |
| Tell Home Assistant's log that something can't be drawn | `tellFailure` in `ui/failure.ts`. The base card does it for a whole card |
| Let code outside a card use the card | `Pick<CardHost, …>` in `ui/host.ts` |
| Close a panel over a page | `ui/close.ts` |
| Let the browser's Back go through the pages within a card | `Steps` in `ui/steps.ts` |
| Know how much larger than usual a phone draws text | `textScale` in `ui/text-size.ts` |
| Let a small button on the plan take a finger beside it | `reachOf` in `features/floorplan/reach.ts` |
| Pick a small thing on the plan in the settings | `listHtml` of a `Mode` in `features/setup/plan/mode.ts` |
| Keep labels and buttons on the plan off each other | `makeRoom` in `features/floorplan/label-room.ts`, which `label-fit.ts` of the Home Map measures for. It remembers each state of the plan, and changes as few rules as it can: every change of a rule costs the browser a look at the style of the whole page |
| Find a place in a room for something of a certain size, whatever the room's shape | `placeIn`, `largestIn` in `features/floorplan/in-room.ts` |
| Write a room's name where a long word may have to go on in a second line | `nameHtml` in `ui/room-name.ts` |
| Fill the screen, or fix something to it, clear of Home Assistant's top bar and a phone's camera and home bar | `pageHeight`, `TOP_EDGE` and `BOTTOM_EDGE` in `ui/styles.ts` |
| Open Home Assistant's menu where its top bar is hidden, or know how high that bar is | `ui/menu.ts` |
| Move something from one place on the screen to another | `ui/fly.ts` |
| Let something move or glow without an end | `breath`, `breathing`, `endless` and `paced` in `ui/beat.ts` |
| Know whether anything that was read of Home Assistant's states is different | `Reads` in `core/reads.ts` |
| Let several things move on one clock, and turn back halfway | `Motion` in `ui/motion.ts` |
| Show a room in the Home Map's side panel, on its floor | `card.pick` |
| Show a card in a window over the Home Map, with its own steps back | `status-part.ts` of the Home Map, and `Within` in `features/setup/page/back.ts` |
| Lay something over the Home Map's plan | an `Overlay` for `overlay-part.ts`, which keeps the keyboard out of the plan meanwhile, and `RoomTiles` when it has a tile for each room |
| Draw a button, a choice of several, a card or a toast | `ui/button.ts`, `ui/selector.ts`, `ui/styles.ts`, `ui/panel.ts`. [What is for what](#how-it-looks) |

## How to add something

### A setting

1. Check that it is one: [rule 1](../AGENTS.md#1-decide-where-it-belongs).
2. Add it to `src/home/settings.ts` as optional, with `about` in words for somebody who doesn't know the code. The
   check, the type, the reference and the schema all come from there. Say which version it is new in: people read these guides
   from `main`, and older cards take a setting that they don't know for a mistake.
3. Give it to the cards through `src/home/home.ts`. If it names a room or a device, check there that it exists.
4. Say what it is called on the page of the settings, in the tables of `src/features/setup/fields/`. The rules make its field, and TypeScript
   refuses a setting that isn't there. `elsewhere` is for what is dragged on the plan or has a form of its own.
   For grouped forms, include the field in the relevant section of [topics.ts](../src/features/setup/topics.ts).
   A label alone does not make a field visible, and a test refuses one that no section has.
5. Run `npm run reference`. [The generator](../tools/reference.mts) writes [settings.md](settings.md) and the [schema](../config/settings.schema.json).
6. Set it in one of the example homes, not in `config/studio/`, which proves that it is optional.
7. Test a right and a wrong value in `test/unit/settings.test.mts`, if it has a rule of its own.

### A text or a language

[languages/README.md](../languages/README.md) says how. A new text is written in every language at once.

### A button or tab

For a household-defined tab use [collections](tabs.md#collections). `home/extensions.ts` checks references and contracts,
`home/tabs.ts` selects visible tabs and `features/device-list/list.ts` draws shared sections. The host supplies its action buttons.
Module choices and entity roles for forms and inspection live in `features/setup/descriptors.ts`.
`config/generated.mts` identifies untouched modules built from a home's source.
`features/setup/inspect.ts` checks candidates without activating modules.
Film blueprint inspection uses built-in descriptors only. It marks private capabilities unverified and omits inputs that depend on them. A new kind of mistake gets a code in `home/diagnostics.ts`. Only add a specialized built-in tab when composition cannot express it.

- **A script, scene, switch or button on the screen:** `actions` in the settings. No code needed.
- **A tab on the Home Map:** its name in `TABS` in `src/home/settings.ts`, its look and when it shows in `tabs-part.ts`, a place in the side
  panel for each of its cards in `page.ts`, and a part that draws them. One that only lists devices goes into `DEVICE_TABS` instead: then the
  setting `tab` of a device, the list, the badges on the plan and the forms know it, and it needs a look, a text for when it is empty and
  [the guide](tabs.md).

Hide it when the home has nothing for it, or make it one that a home has to pick. Every tab can be left out. Add a scenario with it.

### A symbol for furniture

1. It has a name that fits any maker, and other homes have a use for it. What only one home has goes into its
   [own drawing](floor-plan.md#your-own-drawing).
2. Draw it in the file of `features/floorplan/furniture/` where it belongs, for any width and depth, with what is fixed in centimetres. Use
   the [looks](floor-plan.md#your-own-drawing) that are there: they let the light and the colour of the room through.
3. Add it to `SYMBOLS` with its usual size. `about` says what is on which side, if it matters.
4. Give it a name to pick it by, in `features/setup/plan/symbols.ts`.
5. `npm run reference`, and a place for it in an example home. The tests draw every symbol, and compare it with its size.

### Security and Energy

The camera overlay uses `features/camera/view.ts` for the live Home Assistant card and `devices/camera.ts` for detection states. What a camera sees ends at the walls (`features/floorplan/view-cone.ts`), and `camera-cones.ts` draws it on the plan, on Security only.

The tabs are a skeleton on purpose: one part (`device-tab-part.ts`) lists the devices that belong there, and [a home fills it](tabs.md) with its settings and its modules.
Before you add code for one of them, ask whether a module can do it. What needs code is a section of its own, with a picture or a drawing:

1. **What it reads** is a [kind of device](devices.md#a-new-kind-of-device), in `src/devices/`.
2. **What it shows** is a feature in `src/features/`, and `device-tab-part.ts` puts it above the list. It is hidden in a home without that device.
3. **On the plan** `device-tab-styles.ts` says what steps back. A badge with `data-on` belongs to a tab.
4. It keeps [the rules](tabs.md#rules-that-keep-these-tabs-honest) of these tabs, and the guide says what is new.

### A card

1. `src/cards/<name>/index.ts`, with `defineCard`, and its import in `src/home-cards.ts`.
2. `test/fixtures/<name>.mts`, the smallest number of scenarios in `test/coverage.mts`, and its element in
   `test/homes.mts`.
3. A section in [cards.md](cards.md), and the table in [README.md](../README.md#cards). Its name and description in `defineCard` are
   texts too.

### Something two cards need

Move it to `src/core/`, `src/ui/`, `src/devices/` or `src/features/` in a commit of its own, use it in both cards, and
delete the copies. If a card's snapshot changes because the shared version is slightly different, that is fine: say what
changed.

## Periodic updates

Home Map owns its refresh clock. The header and side panel own their rotation and progress clocks.
Room panel owns its one-second updates. Each uses `core/interval.ts` to keep repeated starts idempotent
and releases its timer in `stop()`.

In `cards/floorplan-panel/`, `layers.ts` decides what Back closes and whether anything is open.
`selection.ts` owns the selected floor, open sheet and room last picked for Lights or Climate.
Changing floors closes the sheet. Changing tabs leaves the last pick available. Resetting the
home clears both and selects the configured floor or the first available one. Rooms without a
shape appear in every floor's list. The card coordinates overlay cleanup, robot tracking and redraws.
`light-preview.ts` applies temporary brightness to a copy of the displayed states and owns the delay
after release. Resetting the map cancels that delay. In `cards/room-panel/`, `pages.ts` owns temporary
page selection and equipment fallbacks. The card handles dashboard navigation and resets the selection
when idle photos change.

Room panel sliders own the pointer listeners returned by `dragLevel` or `dragBrightness`. A new
drag, page transition, urgent warning or disconnect releases the previous listeners and cancels
delayed feedback. Retiring a drag does not commit the value or run the normal release callback.

Home Assistant assigns `preview` on dashboard elements. The browser harness sets it before card
configuration. Home Map keeps its lighting controller in a JavaScript private field so the host
cannot replace it.

## Settings cache ownership

The settings page decodes button datasets in `features/setup/page/action.ts` before changing editor state.
Navigation may open a form or copy settings. Saving and discarding require their own explicit actions.
`navigation.ts` derives the active section, return path, inherited topic and initial form actions.
`pending.ts` keeps the edit base, staged settings and room to return to. Opening another form while
changes are pending preserves that base. Resolving a merge rebases the draft. A viewer change creates
a fresh draft owner. Validation, focus, clipboard access and writes stay outside these transitions.

Each decision in `features/setup/page/conflicts.ts` belongs to one review. Typing, dragging or pressing
a form control invalidates the review. If another client saves again, the next decision recomputes
conflicts against the latest settings before accepting a preference. The page uses the outcome to
update its draft or show the next question.

The editor's `features/setup/page/persistence.ts` snapshots the original base and proposed document
before asynchronous validation. Undo uses the last successful write as its expected base. The editor
passes in its session-checked request function and a reload callback. Only a current session can start
the reload or receive a result. The page owns busy state, error messages and success feedback.

The page store resolves and publishes the home. `home/settings-io.ts` owns dashboard reads and writes,
including the save queue, conflict checks and optional Home Assistant writer lock.
An administrator request captures the viewer and connection generation before validation or queueing.
Every request checks it before dispatch and after the reply. Replacing the connection or changing privileges
invalidates pending writes even if privileges return. If the save response is interrupted, one read checks
whether the requested settings are present. An inconclusive read preserves the original failure. Reload and
compare the saved document before trying again. Without a shared lock another client can write between the
last comparison and the save.

The page store keeps its resolved home in memory and caches a successful configuration in the browser for
an identified viewer. The cache key includes the viewer's account and administrator status. A change in
either retires the previous settings read and clears the previous home and cache entry. Entries under the keys of 3.6.1
and before are removed. A connection failure
can still use the working copy for the same viewer. An unidentified viewer reads settings from Home Assistant
and can use the current page's in-memory copy.
Once replaced, a connection cannot reclaim the store through a later update from an old card. The card
asks `homeStore.isRetired` before it takes such an update, draws with it or sends a command. A check for
newer cards ends with the connection that asked for it.

## Film shelf requests

The current viewer, administrator status and connection own the pending film lists. Menus and the
preloader share a request for the same film setup. Resetting a menu releases its interest and clears
its interaction timer. A menu that is put back has the last posters at once. The final consumer leaving prevents the pending result from replacing posters.
The browser poster key includes the viewer, privilege and playback configuration.

## Known exceptions

There are none, and none should come. `test/structure-exceptions.json` would list the files that break a rule the tests can check.
