# Decisions

Why the project looks the way it does. How things work now is in the other documents.

**The goal.** A homeowner can set up and customize dashboards through [Home settings](cards.md#home-settings)
or with an [LLM connected to Home Assistant](setup.md#set-up-the-whole-home). Keep each home's data, scripts and
private modules in its own installation. Share reusable improvements separately with the owner's permission.

| Decision | Why |
|---|---|
| An LLM comes first for setting up and changing a home, in the guides and on the page of the settings. Doing it by hand is the second way, and has to work well too | Rooms, devices, a floor plan and helpers are much work by hand, and an LLM asks for what it needs to know. Somebody without one still wants to start, and to mend something |
| Generate form fields from the [settings rules](architecture.md#a-setting) and provide a full JSON editor | Shared validation keeps the forms and reference aligned. The JSON editor also covers advanced configuration |
| The floor plan can be drawn and dragged by hand too, on a grid of 6 cm, where walls keep their rooms and doors | Moving one lamp shouldn't need an LLM. It wasn't there at first, because a plan drawn by finger is wrong by half a metre: so an LLM stays the first way to draw a whole one, and the sizes are there in metres while somebody drags |
| A home's settings live in its Home Assistant, in the configuration of a hidden dashboard | People can edit them there, and an LLM with ha-mcp alone can. A change needs no build. Only people who can log in see the floor plan, which files in `www` don't guarantee. No integration in Python is needed for it |
| Home health and the settings open over the Home Map, and have no dashboard that people have to know | A page beside the map has no way back where Home Assistant's bar is hidden, and somebody had to make it first. The hidden dashboard still shows the settings: without a map, or when a mistake in them keeps it from drawing, there is no other way in |
| Anybody may use it, companies too, but whoever passes it on shares the source: AGPL-3.0, after 2.10.0 | With MIT a company could sell a version of its own and keep the changes to itself. A licence that forbids commercial use isn't open source, which the Marketplace's default list asks for |
| Start with a [private module](devices.md#private-or-a-pull-request) and offer sharing separately | A household can finish setup independently |
| The code of a private module is in the settings, not in a file | It needs no connection to Home Assistant's folders and no build. An LLM with ha-mcp alone can write it, backups have it, and only people who can log in can read it |
| A home with many private modules writes them as files in a private Git repository, `config/local/`, and the tools make one text of each | Shared code, a history and types, and still nothing to install in Home Assistant. Files that the cards load from its `www` folder would be readable without logging in, and need access to it |
| One kind for any device without its own, with a small fixed set of answers and no HTML from a module | A home doesn't wait for a pull request and a release to see its mower. What homes draw themselves would have to be kept working for ever |
| One file for all cards | One thing to install, one resource, one version. Home Assistant loads every card on every dashboard anyway |
| Devices are a list, each with a kind, a room and an ID | A home can have none, one or several of anything |
| The settings page compares what an automation has from the settings too, and changes nothing in it | An automation has to know its lamps and numbers while no card is open, and a blueprint can't read the settings. Nobody noticed when the two went apart. Automations are Home Assistant's, and somebody may have changed one on purpose |
| Dashboards have almost no options of their own | The same fact in two places goes wrong. What differs between two screens is still an option |
| Walls, doors, windows and furniture are data | An LLM places a door between two points far more reliably than it draws one |
| Furniture is drawn for its measurements, and the light and the colour of the room show through it. No model has a symbol of its own | With the width and the depth from the maker's page a sofa looks like the one in the room, and the next home needs no new drawing |
| On a small screen a name goes into its room, split or smaller, before it goes over a wall. An icon never stands in for it | Over a wall nobody sees which room a name belongs to, and it covers the room beside it. Whoever has the text larger needs to read it |
| The texts are in English in the code, where they belong, and every other language is one file with the English beside each translation | Whoever speaks the language can correct a line without knowing the code. TypeScript refuses a text that isn't in the file. The same keys drive translation checks and local overrides |
| A screen has the language of whoever is signed in, and a home's own words win over the cards' | One home can have people with different languages. A wrong translation is corrected where it is seen, without a release |
| The cards are drawn with lit-html, only its templates and not Lit's components | A name can't get into the HTML any more, and drawn again a card keeps what somebody holds, has open or typed. It needs no compiler, so tests and tools still run the source as it is, and it is less than a fiftieth of the file. What Lit's own base class does, ours does already, with the home, its settings and its messages. |
| Three [example homes](../config/README.md#folders) cover different layouts, devices and module choices | What only works in one home shows at once |
| Wind, not gravity, decides how rain and snow fall on the map, but never up the screen | Seen from above, a storm drives them across the plan. Where the wind blows up the screen people would take that for a mistake, so there they go sideways |
| The home chooses a [background style](cards.md#background-style). Each screen still decides whether anything moves | A wall panel can show the same weather as the map, standing still where somebody asks for less motion |
| Everything that glows or moves on and on does so in steps, on one beat, and glows are slow | A wall panel has a weak graphics chip, and each frame draws the whole screen. Steps smaller than the screen can show look the same and take a quarter of the frames. With half as many steps the glows looked as if they stuttered, and a slower glow is better than that |
| Blur behind the glass is the usual look, and plain glass is an [option](cards.md#slow-screens) of a card | The blur is part of how the cards look. It costs most where the chip is weakest, and only whoever hung the panel knows that |
| The Home Map is the one screen for the whole home. The pages Overview and Robot vacuum went in 2.0.0 | They showed what the map shows, and each had to be kept up beside it. A home without a floor plan has the [small cards](cards.md#pages-and-small-cards) |
| Cleaning everywhere takes two taps on every card, and no card says that a robot cleans until the robot does | From one screen a tap by mistake did nothing, from another it sent the robot through the home. Home Assistant only says that it passed a command on |
| A film [starts on the TV](cards.md#new-to-watch) with one tap | Whoever taps a poster wants to see it, and a wrong one is put right with a tap on another. Up to 3.3.0 it took two |
| A few parts for everything: one card, one button, one selector, one level | Each card once drew its own. With the same colours on all of them there were still 35 plain buttons, and nobody could tell a button from a card |
| The shape says what can be tapped: no corners | A button with a card's surface passed for a card |
| Ordinary buttons have a slate face lit from above. Choices sit on a darker track | Blue buttons were hard to tell apart from selected options |
| Larger buttons are squared off a little | Fully round they look like balloons |
| Only a card's main button is all light blue. What is picked or on is a dark tint with an edge | When tabs, choices, rooms and buttons all had the same bright fill, nothing said where to look first |
| Home on the map has no button for a robot | It is in Chores, a tap away, where the rooms and the way to clean are picked too |
| The cards add up what a home uses, but only from readings that the home has said what they are, and only when it has said that they are all | Up to 3.5 each home had to write a module for it, and a sum with a hole in it or a charger counted twice looks as right as any other. Names, signs and units differ in every home, so nothing is guessed |
| A first draft by hand is a list of things to decide, and its answers are the draft itself | It was JSON below forty entity IDs, and on a phone the text began far below the screen. Kept beside the draft, answers would go apart from what a form or the JSON editor changes |
| Tabs without room go behind More, and the others keep their names | Until 3.6.0 they shrank to symbols, all a tap away. With six tabs on a phone nobody knew what the symbols meant, and with a home's own tabs there is no end to them |
| Warnings are grouped by urgency, and what doesn't answer is a group of its own | Nine warnings in one list hid the one that mattered. A silent smoke detector is no fire, and it isn't fine either |
| Security counts what its devices say, and says no more | A glance has to be enough. "Secure" would be a promise that no card can keep: it only knows of the devices that somebody has listed |
| Back closes what is open on the map, with never more than one entry in the browser's history for it | On a phone Back is how people close things. One entry for each thing that opens would get in the way of Home Assistant's own dialogs, which use the history too, and closing something by hand would leave empty steps. The one that stays is passed over |
| A room's power button is for every light in the room, on every card, and a home says what it leaves alone | Each card had a set of its own: a lamp on a plug went off on one screen and stayed on on the next. Which lamp is an exception only the home knows |
| Security and Energy are tabs that a home fills itself, and are off until it picks them | The project is a skeleton to build any home on, and other people's LLMs build it. They need a place that works on every screen, a contract and an example more than functions that fit one home |
| The home chooses built-in tabs and can append [collections](tabs.md#collections) | One home needs no Chores tab. Another wants a garden tab and the same controls on a separate dashboard |
| [Idle photos](cards.md#photos-when-nobody-uses-the-screen) are automatic on room panels once configured and opt-in per browser on the map | A wall tablet and a phone can share the same dashboard. The owner can also exclude a specific room panel |
| A robot that does nothing after a command is said to, after 45 seconds | Home Assistant asks some robots for news only twice a minute. Earlier, the cards would complain about a robot that is on its way |
| Only an automation works out what a hot tub is doing, and the cards show what it says | It has to go on while no card is open, and an automation can't run the cards' code. Until 3.0.0 the cards had the same rules a second time, and every home its numbers twice. It costs a home without the automation those words |
| What a hot tub was doing is written in a calendar | States are forgotten after some days, and a sensor would say each phase late. Somebody can mend a wrong guess there, and the cards show it mended |
| Which temperature a hot tub keeps goes by its average power and how warm it is outside, not by watts alone or how often it heats | What it loses goes with that difference. The same watts mean standby in winter and ready for use in summer, and every tub has its own rhythm |
| What a new version doesn't know any more is no mistake: a setting that went does nothing, and a card with a new name still has the old one | A home gets a new version with a tap on Update, and nobody should have to mend it after that |

## Left out on purpose

- Kinds for devices that nobody has asked for. If several homes write the same module for
  [any other device](devices.md#any-other-device), it should become a kind.
- What only a home can know about its safety and its energy: prices, which car is at which charger, which windows count, and which way a meter counts. Security and Energy have the place
  for it, and [the guide](tabs.md).
- Languages that are written from right to left. The layout would need work, and nobody has asked for one.
- A colour for a piece of furniture. It was tried. On the plan, colours say what the lamps do and how warm a room is.
  Only a curtain or a blind can have one: it is something to tap, and stood out in a colour already.
- Several homes in one dashboard.
- A picture of the home below the plan that somebody draws by hand. Whoever has one gets a better plan from an LLM, which measures in it.
- An integration in Python that does the work of the helpers and blueprints. It would be a second language and a second
  thing to install. Think again if the Home Assistant side outgrows blueprints.
