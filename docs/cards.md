# The cards

Use [home settings](../config/README.md) for rooms, devices, actions and layout. Put options that vary by screen
on the individual Lovelace card. See [device support](devices.md#what-works-today) for integration requirements.

| Screen | Jump to |
|---|---|
| [Home Map](#home-map) | [Home](#home) · [Weather](#what-it-is-like-outside) · [Heart menu](#the-heart) · [Media](#music-and-films) · [Screen sizes](#phones-folding-screens-tablets-and-large-screens) |
| Map controls | [Lights](#lights) · [Climate](#climate) · [Chores](#chores) · [Security and Energy](#security-and-energy) · [Custom tabs](tabs.md#collections) |
| Wall screens | [Room panel](#room-panel) · [Idle photos](#photos-when-nobody-uses-the-screen) · [Background style](#background-style) |
| Dashboard cards | [Heating by room](#heating-by-room) · [Films](#films) · [Lights and small cards](#pages-and-small-cards) |
| Administration | [Home health](#home-health) · [Home settings](#home-settings) · [Replace a device](#another-machine-in-the-place-of-one) · [Draw a plan](#the-floor-plan-by-hand) |

Cards adapt to the devices configured in each home. Units and time follow Home Assistant preferences.
The [language](../languages/README.md) follows the signed-in user unless the home sets one for everyone.

On every card, right-click a control that has a long press to run the same action at once.

The map introduces room dimming, lamp controls and music browsing with short hints once per visit.
The arrow above the phone panel points the way it opens or closes.

A device that asks for less motion gets cards on which nothing moves on and on. What moved to say something says it with a colour, a symbol or words.

The home's buttons (`actions`) do the same on every card. While a script runs its button is lit, and a tap stops it.

A card that can't be drawn says so in its place, tries again on every update, and tells Home Assistant once: **Settings → System → Logs**
has a line that starts with "Home cards", with the browser it happened in.

## Background style

In [Settings](#home-settings), under **Appearance & behaviour**, open **Background style**. Pick a preview and press **Save**. One choice
applies to the Home Map on every tab, the room panel, the standalone Lights page and the greeting on every dashboard.
In [the settings document](settings.md#home) the choice is `home.background_style`.

| Style | What you see |
|---|---|
| **Classic** (`classic`, the default) | The detailed [weather behind the map](#what-it-is-like-outside), the house and hills on the greeting, and a sky that follows the sun on the room panel and Lights page |
| **Abstract weather** (`abstract`) | Live weather on all four. Rings around the sun or moon, clouds in layers of colour, rain in short strokes and snow in soft dots. The wind still carries them. On the map you can also see rain or snow approaching |
| **Subtle weather** (`subtle`) | Soft shifts in light and cloud cover, fine rain and sparse flakes. Storms darken the sky without flashes of lightning |
| **Ribbons** (`ribbons`) | Still curves that change colour with the light of day. On the map the weather also colours them. There are no moving clouds or falling rain or snow |

All four keep the light and shadows on the plan, snow on the ground, the forecast and warnings. A room panel playing music
still shows the cover of the album when it has one.

## Slow screens

A small wall panel has a weak graphics chip, and drawing is most of its work. All that moves on the cards moves in few steps and at the same moments, so a
panel that nobody touches draws fifteen times a second, or thirty in the rain and while music plays, and not sixty. If one is still slow, try these in this order:

1. **Plain glass:** `glass: plain` on the card. Nothing behind its buttons and cards is blurred any more, and they are nearly solid. It
   takes any card, and the cards that open within it have it too. `glass: frosted`, or no such line, is the usual look. New in 3.4.0.
2. **Less motion** in the settings of the device, for example **Remove animations** on Android and **Reduce Motion** on an iPad. The weather stands
   still then, and the glows are steady.
3. **A calmer [background](#background-style)** for the whole home. On the map only `ribbons` has no moving weather, on the other pages `classic`
   has none either.

```yaml
type: custom:room-panel-card
room: study
page: home
glass: plain
```

An option counts for every screen that shows the dashboard. Give a slow tablet a dashboard of its own if the others should keep the frosted glass.

## Home Map

`custom:floorplan-panel-card`

| Option | What it does |
|---|---|
| `floor` | The floor that shows first, by its ID. The first one unless set |
| `glass` | `plain` for a [slow screen](#slow-screens) |

With one available tab the map opens it without a tab bar. If Home is left out, a missing or outdated link opens the first available tab.
With no available tabs the plan opens on Home.

[Collections](tabs.md#collections) with `map: true` add tabs after the built-in ones. A collection ID goes in
`home.collections`, outside the list of built-in tabs in `home.tabs`.

The tabs are in the top bar, or along the bottom edge on phones: Home, Lights, Climate and Chores, and [Security and Energy](#security-and-energy) in a home that picks them. Each can be
left out. Lights, Climate and Chores show when the home has something for them. With more tabs or larger text than there is room for, only the open one keeps
its name, and the others are symbols. Tap **Home** to clear the selection. The open tab is in the address (`#lights`), so Back returns to
Home. On every tab Back and Escape close what was opened last: a popup, a list of all rooms, the music library, the menu for films, a room's sheet, or
[the window behind the heart](#the-heart). What has pages of its own goes back a page at a time.
With nothing open on Home, Back leaves the map. The plan keeps its place and size on every tab: what it shows changes, and what a tap on a room does. Lights and
Climate open on the room picked last.

Home Assistant's own menu stays within reach. On a phone, folded or not, only its top bar has the ☰ button. Where kiosk
mode hides that bar, the map has the button beside its clock. A home that hides the menu too (`hide_sidebar`) gets none.

**Don't put other views on the map's dashboard.** Give the map a dashboard of its own, with this one view:

- Home Assistant shows views as tabs in its own top bar. With the map's own there are then two sets of tabs on the
  screen, and each may have a Home.
- Other views need that bar, and it takes its height from the plan. Where kiosk mode hides the bar, nothing on the map
  leads to them.

Put other cards on another dashboard.

One thing at a time can lie over the plan: every room's lights or climate, or the music library. The same button
closes it again, and so do its ✕, Back, Escape, another tab and another floor. Meanwhile a keyboard and a screen reader reach
only what can be seen, and closing it goes back to the button that opened it.

**With a keyboard** opening a room moves focus to its close button. On compact layouts Tab skips the raised plan until the sheet closes.
Tab goes through the rooms, the lamps and the badges for locks, detectors, appliances, robots and speakers, and Enter or Space presses
them. Each badge has a name that says how its device is. In a song the arrow keys go five seconds on or back, Page Up and Page Down half a minute. On a graph
they go through its values, and a screen reader says them.

### Home

The plan shows the light of the lamps and the sun, and each room's temperature and humidity. A lamp with bulbs in several
places, a light strip or a string of lights is [drawn as it hangs](floor-plan.md#the-steps), and lights the floor
from there. Spotlights shine in a soft cone each, towards what they point at, with the level and colour of their own bulb. A lamp with
`hide_bulbs` in the settings shows only its light. The bulbs of a Christmas tree have their own colours and twinkle, unless the device asks for less motion. Each TV with
`turn` in the settings is drawn where it stands, and lights the floor in front of it while it is on. [Furniture](settings.md#symbols-for-furniture)
is drawn for its real size, and the light shows through it. Curtains with `line` in the settings hang in folds from their rail, spread as far as they are closed and
in a bundle when open. Blinds are a straight band. `colour` is the colour of the cloth. Many motors only say that they start and where they
end up. With `travel_seconds` the plan shows those moving too, unless the device asks for less motion. Safari can't show it. Tap one to open or
close it. A green dot means that a sensor notices somebody. A home with several floors has a button for each, [below the plan
or beside it](#phones-folding-screens-tablets-and-large-screens). Robots, warnings and rooms switch to the right floor by themselves.

#### What it is like outside

Behind the plan, on every tab, is the sky over the home. In the [three weather styles](#background-style),
rain, snow and fog are all round it, and stay out of the rooms. A room that is
[`outdoor`](floor-plan.md#the-steps), such as a balcony, is open to them.

- **The sky** follows the height of the sun without a step. Its glow and the shadow of the home are on the side where the sun or the moon
  is, and stars come out when the sky is clear.
- **Clouds** are as many as the weather entity says, seen from above, and drift the way the wind blows.
- **The wind** drives everything. In a calm, snow sinks straight down the screen. The more it blows, the more rain and snow slant and the faster
  they go. From about 10 m/s they come in squalls. In Classic they leave longer streaks and race sideways through veils of blown snow or spray
  in a storm. Any unit of the weather entity will do. One that says nothing about wind gets a breeze.
- **Rain or snow on its way** shows six hours ahead: a dark bank of clouds stands on the side that the wind comes from, and moves in.
- **Snow settles** outside, along the walls and the railing first. It stays while it is cold, and goes when it is above zero. For that the card
  asks for the weather of the last seven days, so Home Assistant has to keep the history of the weather entity. Otherwise it knows only
  what it has seen itself.
- **The sun** lies on the floor in the shape of the windows, with [their posts](floor-plan.md#the-steps) once it is 15° up. A low one passes over
  the floor and shines on the walls at the back. They light up the floor in front of them, and the whole room a little.
  So does a [closet](floor-plan.md#the-steps) with the sun on it. It stops the light like a wall, that of the lamps too.
- **Daylight** comes in at every window, whichever way it faces, with the sun or without. A spot on the floor is as light as the piece of sky that it
  sees: bright by the glass, darker beside the window and further in, with some of it through an open doorway, and less below the
  [roof of a balcony](floor-plan.md#the-steps). The walls throw a little of it into every room. It starts at dawn as a glow by the windows, while the
  rest of an unlit room stays dark until the sun is high or shines in, and there is less of it through clouds, rain and fog. In Climate and Chores only the floors get
  lighter. A home can have [floors with a colour, boards or tiles](floor-plan.md#the-steps), and daylight brings that colour out.
- **The lamps** shine through windows onto a balcony or other outdoor floor drawn on the plan. On Home and Lights, each lamp
  casts its own colour as far as its glow reaches. Glass lets half the light through.
- **Curtains and blinds** with a place on the plan stop all of it as far as they are closed: the sun, daylight and moonlight on the way in,
  and the lamps on the way out.

Nothing has to be set. A home without a weather entity has a clear sky. A device that asks for less motion shows the same weather, standing still, and so does a screen with [Less motion](#the-heart) switched on.

With no room selected, the side panel begins with the home's buttons (`actions`), followed by [music and films](#music-and-films) and weather.
A running script shows **Stop**. Holding Enter cannot confirm a command. Press again after releasing the key.
Going back through the controls with Shift+Tab brings the map into view before operating a covered badge. A robot is started in [Chores](#chores). A button with `confirm` waits three seconds for a second tap on that same button, even when another runs the same action, and says its whole
`name` meanwhile, clear of the button. It keeps its size and place, and any other tap cancels it.
It only confirms what the first tap meant. When somebody else was faster and the button would do something else by then, the second tap does nothing,
also when it is back as it was a moment later, or when the settings put another entity behind the same name. That
goes for every button with two taps: a switch, a script, a robot or a washer. On every card, cleaning everywhere takes two taps too, and says which floor
in a home with several.

The temperature is marked **At home** for a local reading or **Forecast** for the weather service. The forecast lists wind and precipitation units.
If the forecast subscription fails, the card asks again after 1, 4 and 16 seconds and then once a minute, while the same feed is open.
The weather card shows the weather now, for the next eight hours and for the next five days. An hour has its wind below the temperature,
and then its rain or snow. A day has its wind at the end of its row. The arrow points the way the wind blows, the speed is in the unit of the line at the top,
and strong wind, from 15 m/s, is amber. What the forecast doesn't say is left out.
A weather entity that has a forecast by the hour and none by the day gets its days from the hours: the lowest and highest temperature, the strongest
wind, and the weather for most of the day, or what falls when that takes a quarter of it.

When there is maintenance to do, its count replaces the quiet greeting. "All quiet" shows only while every lock is locked, every garage door and
gate closed, no siren sounds, and an alarm system is disarmed or armed without a bypass. What is on Security has to answer too: a window there that lost its
connection may stand open. While one of them is open, moves or doesn't answer the greeting leaves that out. A siren that sounds is a warning, on every tab.
The headline says the one thing that matters most right now. Below it a line takes turns with the rest: guest mode while
it is on, how warm it is, the lamps, the music, and what heats for hours. A headline about a warning has up to two lines, on a small screen in the place
of that one, and a tap on it opens all warnings. So does [the heart](#the-heart), the button at the top right. On an upright phone the worst warning and its
place come before the clock, which gets smaller, and how many more there are is only on the button.

**Official weather warnings** are among the warnings when `weather_warnings` in the [settings](settings.md#home) names an entity that has
them: "Severe gale or storm · orange warning from 18:00". The list behind the button has the rest of what the weather service says.

- One shows from a day before it starts until it is over, the worst first. Orange and red count like an open door, yellow like a reminder. None
  gets the banner that smoke and leaks have: a storm may last all day.
- The entity has the warnings in the words of [CAP](https://en.wikipedia.org/wiki/Common_Alerting_Protocol), which most weather services use:
  `headline` or `event`, `description`, `onset`, `expires`, and `severity` or a colour. They are its own attributes while it is on, as with
  Home Assistant's MeteoAlarm for Europe, or a list named `alerts`.
- Choose the entity for the place where the home is. The cards show what it has, and don't look at where that is.
- The words are the weather service's, in the language that the integration is set to.

Tap a room for its controls, with a line between one function and the next. First is a bar for its light, with the scenes used most right below it.
**Lights** above them opens the Lights tab with this room, where [each of its lamps](#a-rooms-lights) has a bar. A home without that tab has them last in the
sheet instead. The climate card opens the Climate tab, and its temperature and mode buttons still work. Below are the room's own devices: locks,
doors, curtains, heaters, appliances, [whatever else there is](devices.md#any-other-device), such as a mower, speakers and detectors.
One row moves all the curtains of a room, and **One at a time** has a row for each. Then comes **Vacuum this room**, for rooms the robot
can clean on their own. Where it knows two rooms as one, the button names both.

For a [heater](settings.md#kind-heater) with **Manual reset after power loss**, the badge and room show readings only.
The badge says what it is doing, such as "Heating up" or "Keeping 38°", and the room how much it draws.
Open the badge or expand the row for six or 24 hours of estimated high draw. Stripes mark lost contact.
Steam and the rotating line follow a minute above the heating threshold. This cannot tell you the water temperature.
With [the automation that works out what it is doing](devices.md#what-a-hot-tub-is-doing) they follow that instead: "Heating up",
"Keeping about 38°", "Likely in use" or "Cooling down", with how long. A pause between two bursts of heat then changes nothing, and it steams while
it is warm enough for use. This is an estimate, and "Likely in use" comes about 25 minutes after somebody gets in.
In the expanded row a bar says what it was doing in those hours, above the one of its high draw, with how long each took. That is what the calendar of
the automation has. Reopening the row or changing the period fetches calendar corrections immediately. The open row also checks periodically.
Energy totals and plug readings appear when configured. After an off-to-on transition check the reset at the device.
With a no-draw limit configured, ten minutes at or below it while on adds a reminder. Two minutes of draw clear
the reset prompt. Lost contact breaks the timers. While there is a draw its number keeps moving, so one that stands still for five
minutes, unless configured otherwise, has lost contact. No draw may be the same number for hours.

Lock a door from its room. To unlock it, tap the lock on the plan or **More** in the room, and use Home Assistant's own
dialog.

### The heart

A lock that is jammed or doesn't answer is a warning. So is an alarm system that waits for its code or doesn't answer: it comes before an open door. One
that went off is a danger, with the red banner that smoke, gas and leaks have. These remain visible while editing settings, including during review.
Of two dangers the headline names both. A detector in danger or offline always says its room, also when it is the only one of its kind. Without a room in the
settings it says none.
For administrators a small gear on the heart or warning button indicates access to settings.
The button at the top right shows the number of warnings, or a heart with how many things need attention in [Home health](#home-health). It opens
a window over the map with

- the warnings, each of which leads to its room or device, in [groups](#how-warnings-are-grouped) with the number in each
- all of Home health. Below a warning it leaves itself out when there is nothing to look at, so that nobody reads it as an all-clear
- **All devices:** every device of the settings in a list over the plan, by room, with what each says and what can be done there. The rooms with a warning come
  first. It has the devices of every floor, and also the ones that are in no room and not on the plan. Lights and thermostats have lists of their own
- **Photos on this screen,** in a home that has set some: a switch for [photos when nobody uses the screen](#photos-when-nobody-uses-the-screen)
- **Less motion:** a switch that lets weather, glows and everything else on this screen stand still. Everybody has it, and each screen remembers its own.
  It goes for every card there but a room panel. On a device that asks for less motion it is on already
- for administrators, **Settings**: [the settings of the home](#home-settings), in the same window. It stays open after a save, while the map behind it
  shows what changed. What was saved last can still be undone after a look at the map.

Neither needs a dashboard of its own.

#### How warnings are grouped

| Group | What is in it |
|---|---|
| **Danger** | Smoke, carbon monoxide, gas, a leak, an alarm system that went off, or what a private module calls `danger`. The red banner has these too |
| **Needs attention** | What somebody has to do something about soon: an alarm that waits for its code, a jammed lock, an open door, a robot that is stuck, an orange or red weather warning |
| **Not answering** | A detector, lock, sensor, thermostat or alarm system that is offline. Nobody knows how it is: that is no danger, and it isn't fine either |
| **Reminders** | What can wait, such as a finished load or a yellow weather warning |

- The first warning is always the one in the headline. **Not answering** therefore comes before **Needs attention** when the headline is about something silent.
- A group without a warning isn't there, and every warning is in one group and counted once. Two devices in the settings with the same entity and name count as one.
- The number on the button is all of them. Its name for a screen reader also says how many are a danger.
- What Home health finds, such as low batteries, is below the warnings and not among them.
- A screen reader hears a danger when it begins or changes, not each time something else in the home does.

### Music and films

While a track is playing or paused, **Move to** transfers its queue. An offline speaker cannot accept playback commands.
**Film lights** and **Break lights** change lighting independently of the playback buttons.
After a change of player or a refresh, the latest request decides what was played recently.
If the library cannot answer, the card can try again on a later update.
Switching accounts or changing administrator access clears the open library's search and folders.

One card in the side panel on Home. While nothing plays, it has the last song with a button to go on, and what was played or
added last, one tap each. When space is tight, the library and film shortcuts wrap below the recent covers. Their buttons grow
with the labels. While music plays, it is the player with its volume. While a film plays or is paused on the TV, its
controls and progress take the place of the music, with the lights for it below, and that TV on the plan glows. When the film
stops, the music comes back.

**All music**, the cover, or holding the speaker on the plan opens the music library over the plan. The record player has the
side panel meanwhile, with a button for each speaker to move the music there. **Recent** lists playlists and albums: played
last, then added last. Tap a cover to play it: the plan comes back, and the cover flies to the speaker. Tap its name to see
the songs without playing anything, and there **Add to queue** to pick several. Radio shows once the library has stations. For a player without a
library, the cover opens Home Assistant's details.

**Movie night** opens the [menu for films](#films) in the side panel, and its lights show on the plan. The TV on the plan opens
it too, and so does the films room's sheet. Where the panel is below the plan, it slides up as far as the menu needs, at most to the
top bar, and back down when the menu closes.

### A room's lights

With a keyboard, Tab to a room name or a lamp on the map and press Enter or Space. A bar has its own
focus beside the switches. Use arrows for a step, Page Up or Page Down for ten, Home or End for the limits.
Enter on a room bar opens that room. The same keys adjust brightness, colour, warmth, alarm amounts and film levels
where those controls are available.

**All lights**, in the room's sheet on Home and in Lights, dims what is on in the room, or everything when nothing is. A room with one lamp has the
bar of that lamp in its place. In Lights each lamp has its own bar, and its icon switches it. The button at the end opens [the lamp's
menu](#one-lamp-or-one-bulb-of-it), and so does holding the lamp on the plan of Lights. The scenes are right below the bar for the whole room: three
of them, and the rest behind **More**. They start with the room's `favourite_scenes`, whatever their IDs, then come the ones named like the room's
light, used last first. They keep their places until the room is opened again.

In the room list, lamp buttons wrap onto more rows to stay large enough to tap.

The level of a room or a lamp is the average of its bulbs that are on, the same on every card and in Home Assistant's
light groups. What can only be on or off, such as a plug, doesn't count. Where nothing else is on, the level is 100%.

Lights of the room that are no lamp on the plan are at the end. Numbered ones, like "Spot 1" and "Spot 2", are one lamp
there, unless `home.separate_lights` has their name.

**Which lights go with a room's power button?** All of them, and the same ones on every card: the room's `light` group, its
`more_lights` and its lamps on the plan. They also move with the room's bar and count in "3 of 5 on". To take one out, such as an aquarium or a
Christmas tree, tell your LLM, or open the room on the page `/home-cards` and switch it off under
[Lights that go with its power button](#home-settings). It stays in the room's list with a button of its own, marked
**On its own**. Restoring one lamp from an excluded group keeps the others independent. In the settings it is [`lights_apart`](settings.md#roomsroom). A room with none left has no power button, and says that each light is on its own.

A lamp that is drawn in another room and is in this room's group goes with both. Where rooms share one `light`, each lamp goes with the
room that it is drawn in.

### One lamp, or one bulb of it

The menu of a lamp sets its brightness, white, colour and effect, whatever it has of these. It opens for the whole lamp. A
lamp with several bulbs has a row to pick one of them, each with a dot in its colour, or a ring while it is off. Then everything in the
menu is about that bulb, its power button too, until you pick **All**. The bulbs are called what tells them apart: "Kitchen spot 1" and
"Kitchen spot 2" are 1 and 2. **Blink** shows which one it is, where the light can do that. A bulb that is offline can't be picked. The
menu of **All lights** is about the whole room.

What the lights have now is marked among the whites and colours, and below these is a scale for the finer choice: how warm the white is, or
which colour and how strong. While the bulbs differ, nothing is marked, and choosing gives all of them the same. The name at the top opens
Home Assistant's own details.

On the Home Map the menu lies over the side panel, or at the bottom of a phone or an upright tablet, so that you see the light on the plan
change.

### Lights

The **All rooms** list updates brightness even for rooms with no lamps drawn on the plan.

The plan shows only light, with one button for each lamp, however many bulbs it has: tap it to switch the lamp, hold it for [its
menu](#one-lamp-or-one-bulb-of-it). A light strip can be tapped and held where it hangs, too. The rooms' names say how bright they are, and rooms without
light are darker. Tap a room to open [its
lights](#a-rooms-lights) beside the plan. Drag sideways across a room to dim it: the light on the plan follows. A folded
phone has no room for the lamps' buttons, and there a tap on a strip is one on its room.

On another floor the panel shows a room of that floor. Pick one of another floor in the list, and its floor shows.

**All rooms** turns the plan into a list. Each room's label, with its name and level, opens into a bar, left and right as on the
plan, and closes into the label again on the way back. A device that asks for less motion shows the list at once. Drag a bar to
dim its room, and everything else steps aside so you see the light change. Its icon switches the room, the small buttons switch
one lamp, and holding one opens its menu. **Dim**, **Warm** and **Bright** are for every light that is on. The same button, ✕,
Escape or a tap beside the list goes back to the plan. **All off** is always in the panel, and is for the whole home.

A room with lights that don't answer says how many beside its level: "4 lights · off · 1 unavailable". **Offline** means that none of them answers.

### Climate

The rooms take the colour of their temperature, or of their humidity, and it shows through furniture and TVs. A room without a
sensor shows just its name, and **Unknown** means that a reading is missing. Tap a room to open it beside the plan: what it is
now, its target with − and +, its last 24 hours, and the modes of its thermostat. Its name opens the thermostat's details.
Below the chart are the times that have room: with a 12-hour clock or larger text there may be fewer.

The line has the colours that the rooms have on the plan, with a number at its highest and its lowest. The dashed line is the target
as it was at each time. It stops where the thermostat was off, and leaves out targets that somebody only passed on the way to another.
Behind it, orange is when the thermostat was heating and blue when it was cooling, with the time that makes together. Move the mouse
over the chart, or a finger sideways, to read a time: what it was, the target, what the thermostat did, and how far the radiator was
open. Home Assistant has to keep the thermostat's history for that. Where it doesn't, only the target of now shows, at the end.

**24 hours**, **Week** and **Month** say how far back the charts go, for every room. It is 24 hours until somebody picks another one. A
week is drawn by the hour and a month by four hours, from the averages that Home Assistant keeps for good. It keeps them for sensors
that say what they measure (`state_class`), which most do. Of others only the last day shows. What a thermostat did it forgets after ten
days, unless its recorder is [set](https://www.home-assistant.io/integrations/recorder/#purge_keep_days) to keep more, so in a month the
target and the heating begin where it still knows them, and there is no total. Of a week and a month the cards ask what the thermostat was
once for each part they draw. A target that is more than five degrees from all that was measured runs along the edge of the chart.

**All rooms** lays every room's chart over the plan: temperature, humidity, or how far each radiator is open. Tap one to look at it
closely: its chart gets most of the place, with its numbers, what its colours are and what it is the average of, and the panel has its
target and modes. The other rooms stay below it, small, to compare or to pick instead. **All rooms** at its top goes back to all of them,
and so does Escape. A room on another floor brings that floor along.

### Chores

Both the moving robot and the dock on Home lead to the robot. The rooms that you pick wait for the button that starts, right below them. **How to clean** is
apart from that: the robot has another mode as soon as you tap it.
Use **Clear** to remove a selection. The start button keeps its scope during confirmation.
The program of an idle appliance is at hand. What is set less often, such as the temperature, is in one line below it, which opens with a tap.
An appliance has only the buttons that are right for what it does, on every card. While it runs or waits to start these are **Pause** and **Stop**, and
**Resume** and **Stop** while it is paused. **Power** is there while it is off, ready or finished. When it needs you or has an error, **Start** and **Power** take a
second tap, as **Stop** always does. While it is offline it has none, unless its switch says that it is off. The plan says the same as Chores: "Paused" or
"Needs attention", and how long it takes only while it runs.

The same plan picks rooms for the robot. Tap rooms, choose how to clean, and start: one command takes them all. With
nothing picked it cleans everywhere, on the second tap. The cards say that the robot was asked. Whether it cleans, it says itself. One that has done
nothing 45 seconds after a command gets **No reaction yet** on every card, with a way to its details here. A robot without a connection gets no command. An explicit selection always sends just those zones, even when every mapped room is picked.
If a robot reports a different map ID, match the rooms again before sending it to a room. Rooms that the robot knows as one are picked together. The picks stay on the screen
where they were made. They clear when the clean ends, when another robot shows, and when its map or the home's settings
change. With several robots, the one on this floor shows, and the others are a tap away, with their floor. While it cleans, the small robot on its
card drives up and down its rows. The card also has three
buttons for what is needed less often: **Settings** has how it cleans, **Dock** the jobs of the dock and a button to find the
robot, and **Upkeep** the wear of its parts. The appliances are below, with their programs and controls. The robot's and the appliances'
markers on Home open Chores, and so does a room with an appliance and nothing else to use: with a lamp, a lock, a curtain or a speaker in it the
room itself opens. In a home that leaves Chores out the markers open the device's details, and every room opens. In Chores a tap on a room that the
robot doesn't clean shows the appliance in it. Hold an appliance's marker to mark it as emptied.

### Security and Energy

Two tabs that a home picks and fills with its own devices. They are only there when [`home.tabs`](settings.md#home) lists them: in
[Settings](#home-settings) under **General → Home Map → Tabs of the Home Map** they have a tick, as every tab has.

- **On Security** are the locks, cameras, doors to the outside and detectors, without any setting. Everything else says so with
  [`tab`](settings.md#devices): an alarm system, a garage door, a window.
- Tap a [camera](tabs.md#cameras) badge or **Live view** to watch over the plan. **More** opens Home Assistant’s details. Close the overlay to stop viewing.
  The Security tab also draws [what a camera sees](tabs.md#cameras), brighter while it detects motion or a person.
- **On Energy** is what says so: a meter, solar panels, a battery, a charger, a boiler.
- **Security begins with a few counts** of what is on the tab: "1 unlocked, 1 locked", "4 clear, 1 unavailable". The group with the worst in it is first. A
  device that doesn't answer is counted as unavailable, never as locked, closed or clear. [What counts as what](tabs.md#the-counts-on-security).
- **The side panel** lists them, also those that are in no room. What there is a warning about comes first, and on Security then what is open or unlocked. One with facts, buttons or something to set has a section of its own.
- **On the plan** only the badges of these devices show, and the lamps step back. A tap on a room opens it, as on Home.
- **An empty tab** says what belongs there, and gives an administrator a request to copy for an LLM.

- **Energy begins with Now** in a home that has said [what its power readings are](tabs.md#say-what-each-reading-is): what the home uses, whether the grid takes or gives, the
  solar panels and the battery, and what single things use. Two bars show what comes in and what goes out while all of it is known. A reading that is missing is said, and nothing
  is worked out from it then. The list below doesn't repeat what is said there.

The cards show what each device says. Whether a home is safe they don't know: [a home's own module](tabs.md#a-module-that-puts-things-together) may.
[tabs.md](tabs.md) is the guide for whoever builds on these tabs. Warnings show on every tab, also in a home without Security.

### The robot on the plan

A robot that says where it is has a marker that follows it. Its arrow shows the reported heading, or the direction of
travel when there is none. The dotted trail breaks at walls, stops at the dock, and gaps of 30 seconds or more. During a
job, **Last seen** marks a position that hasn't changed for at least 30 seconds, and the room's highlight clears until a
new reading arrives. Any other robot says at its dock that it cleans, goes home or needs help.

A robot that says which rooms its map has is compared with the settings. When they no longer fit, a warning leads to the
page `/home-cards`, which says what to match again. A room that its map doesn't have can't be picked. With
[`map_id`](floor-plan.md#a-robot-that-says-where-it-is) in the settings, another map is noticed too.

### Tabs that don't fit

The tabs are in the order of [`home.tabs`](settings.md#home), and after them the [collections](tabs.md#collections) with `map: true`.

1. While all of them fit with their names, all of them show.
2. Then each gets only as much room as its name needs.
3. Then the last ones go behind **More**, as few as it takes. The names of the others stay.

The menu behind **More** stays on the screen: it opens on the side with more room, scrolls where it is longer than that, and goes along when a phone is turned.

The open tab always shows, also when it is one from **More**. A name that is too long for the bar is cut short there, in letters that can still be read, and **More** has it whole. Put the tabs that you use most first. Links, Back and reloading a page lead to any tab, wherever it is.

### Tapping small things on the plan

A button on the plan takes a tap up to 44 pixels across, although it looks smaller. Where two are close, each has its half of the space between them, and a room's
name keeps all of its own place.

### Phones, folding screens, tablets and large screens

- Where the side panel is below the plan, the plan goes from edge to edge of the screen, as long as the panel's first row of buttons
  still shows. It is pinned, and the panel slides over it, with the home's buttons first. A tap on the
  panel's top edge slides it up, and another one back. Pick a room in Lights or Climate, and it slides up as far as the first bar or button needs.
- On compact phones, tap a room to set its lights. The plan moves so that the room stays in view above its controls.
- Unfolded screens (up to 939 CSS pixels wide, at least 560 high, at most 1.5 times as tall as wide, or 1.25 times below 600
  pixels) have the lamps' buttons in Lights. Landscape puts the controls beside the plan from 750 pixels. Below 600 the tabs are
  along the bottom edge.
- On an upright screen the plan stands, and on a nearly square one with the panel below it, it lies: it is turned when it is drawn
  the other way. Beside the side panel a plan that is taller than wide lies too, where that makes it more than a tenth larger, as on most
  computers. There the largest floor decides for all of them. Where the panel is below, its first buttons show under the plan. Only on a nearly square screen below 600 pixels, also when larger text
  makes it that narrow, the plan takes their place, and just the panel's edge shows.
- The buttons of the floors have their [symbols](floor-plan.md#the-steps), or their names without any. They are in a row below the plan or
  in a column to its left, with the highest floor at the top: whichever leaves the plan larger. The largest floor decides for all of them.
  On such a cramped screen they go to the top of the panel, but only where the plan would lose more than a tenth of its size to them either
  way.
- Larger text, which Android's apps draw without making anything else larger, gets the layout of a screen that is as much
  narrower. The top bar leaves the room to the plan: its clock doesn't grow, its other text by a fifth at most.
- A label is inside its own room wherever it fits there, as near as can be to its place in the settings. Outside, in a strip that is too
  narrow for it, it stands upright.
- Where at least three names, and a third of them all, are too wide for their rooms, all labels are only letters, without a box that covers
  what is in the room, and have one line. Each is as large as its room allows: a long word goes on in a second line, before the ending that
  it shares with other rooms (Schlaf-zimmer, Bade-zimmer), and letters get smaller only after that. [A soft hyphen](settings.md#roomsroom) in
  the name says where else to split it.
- Any other labels on the plan that would lie on each other keep one line: the name, or the reading in Lights and Climate. When that goes for
  at least three, and a third of those with two lines, all of them get one. If one line isn't enough they step apart, and if there is no
  room for that either, all labels are only letters. A badge under a label or on another badge steps aside, and where it can't, the label
  keeps one line for it or goes elsewhere in its room.
- Labels and badges stay whole at the edges of the screen.
- In a window higher than 1080 pixels the side panel gets wider with what is in it, and the labels' letters grow further with the plan.
- A crowded plan, where names and badges would cover more than a fifth of it or names are too wide for their rooms, has only the badges on
  Home that say something: what is on, plays, is unlocked, waits or needs help. The others are where a tap on their room leads, and a robot
  is in the side panel. A device that belongs to no room of the plan keeps its badge.
- Every page keeps clear of a phone's camera and home bar. Home Assistant's app says how much room they take.

### Every light of the home

**All off** in Lights turns off every light of the home, also the ones that a room's power button
leaves alone. The home total includes independent lamps. Missing readings are reported separately.
**Off requested** means Home Assistant accepted the command. The lamps report when they go off.
The headline and the greeting count the same lamps, each of them once. Numbered lights of one kind that aren't on the plan
are one lamp.

## Room panel

Smoke, carbon monoxide and gas alerts remain visible even when the home has no rooms.

`custom:room-panel-card` is designed for a small landscape screen. The legacy `custom:living-room-panel-card` name still works.

| Option | What it does |
|---|---|
| `room` | Room ID from the settings. Defaults to the main room. An unknown ID displays an error |
| `page` | Use `home` and, if needed, `music` in separate panel views |
| `hide` | List any combination of `films`, `music` and [`photos`](#photos-when-nobody-uses-the-screen). Invalid values display an error |
| `glass` | `plain` for a [slow panel](#slow-screens). Set it on the music view too |

For a study panel with music but no films or idle photos, use this card configuration. Apply the same
`room` and `hide` options to the music view.

```yaml
type: custom:room-panel-card
room: study
page: home
hide: [films, photos]
```

It is laid out for 667 × 375 and scales with the space it gets, also down to 480 × 272. A button takes a tap on at least 44 × 44 pixels there too, except for five
in a row under a song, which share what there is. The light tile shows as many lamps as fit, and the Lights page has them all. A long list of lamps scrolls within the Lights page so the readings stay legible. Where its buttons would be too small for a finger, as on a lower
screen or below Home Assistant's own header, it keeps the climate, the light, the curtains and the first buttons at a good size. The scenes, the other
buttons and the player or the humidity are behind **More** then. Hide the header on the panel to have all of it on one page. The two views link to each other by their paths `home` and `music` on
the same dashboard, or by `home.pages.panel_home` and `panel_music`.

Drag anywhere on the light tile to dim the room, or press the bulb to switch it. The row of lamps opens the Lights page,
with a bar for each lamp, a button that turns all of these off or on, the warmth of the lit ones, and every scene. The lamps are the same as [on the Home
Map](#a-rooms-lights). What you tap shows at once, also when the lamps need a second to say so themselves: the light, its level, the
thermostat's mode, and which scene you picked. If Home Assistant refuses, or nothing answers within three seconds, the panel shows how it really is.
A tap counts when the finger comes up on the button where it went down, even if it rolled a little. A thermostat with more than three
modes has one button for them, which opens its details, and three have a row of their own. The low tile shows humidity, or a one-row player while the
speaker has something loaded. An appliance appears in the header only while it runs or needs attention. The robot's
button cleans this room, and names the others when it knows several as one. When it can't clean this room on its own, it cleans everywhere, on the second
tap.

A room with curtains, blinds or other covers has a tile that opens, stops and closes all of them, with a bar for how far each is open. With
several, their name opens a page with a row for each. Missing or unavailable covers have no known position.
Group commands reach only the available covers.

A room with an [`alarm`](settings.md#roomsroomalarm) has it beside the weather: when it rings next, with the day if that is more than a day away,
or that it is off. Tap it to move the time by an hour or five minutes, and to turn it on or off. Moving the time turns it on once Home Assistant accepts the new time,
and the page says so while it is off. Turning it off or leaving the panel while waiting cancels that step.
If the time was saved but the switch failed, the panel says so. With `weekend`
there are two of them, one for Monday to Friday and one for Saturday and Sunday, and each switch says its days and whether it is on. It rings while it is on, also when no screen is.

What happens then is up to [its automation](../home-assistant/README.md#a-wake-up-alarm). What has a helper in the settings can be changed beside
the time: whether the alarm opens the curtains, whether it raises the lights, how bright they get and how long that takes. New in 2.7.0.

When the header is full the date goes first, and only as a whole. On the lowest screens, from 260 pixels, nothing is below the edge.

The home's buttons with `room-panel` in `show` are here, and the menu for films if the home has one. A button with `rooms` is only on
the panels of those rooms. The rest is the same on every panel that doesn't `hide` it: the films, the player, the weather and the warnings.

## Photos when nobody uses the screen

**New in v3.3.0.** Show a slideshow with the clock, date and available weather when a screen is idle.
Without [`home.photos`](settings.md#homephotos), screens keep their usual behaviour.

1. Open **Settings → General → Idle photos**. Enter the media browser folder ID
   for an album or folder. Use the folder's `media_content_id`, for example `media-source://media_source/local/wall`
   in the [townhouse](../config/townhouse/settings.json). Choose a delay in minutes (default 5) and save.
2. **Room panels** show the photos automatically. To exclude a panel, add `photos` to its [`hide` list](#room-panel).
3. **Home Map** requires an extra step on each screen. Open [the heart](#the-heart), enable **Photos on this screen**
   and close the menu. The browser remembers this choice for everyone using it if local storage is available.

Photos shuffle once per minute without repeating until the folder is exhausted. The cards skip videos and subfolders.
Photos with a similar shape fill the screen. Others fit inside it. An empty folder leaves the dashboard visible.

A tap, swipe or key dismisses the photo. The first tap does nothing else. The map resumes where you left it.
A room panel returns to its configured page.

**If photos don't appear**, check the following.

- A configured `home.guest_mode` switch must report `off`. An unavailable switch keeps photos hidden.
- Switching viewers, access rights, connections or folders clears both photos and reloads the album.
- Playback on the main music player, an active film or a warning needing attention interrupts the slideshow.
  A finished-load reminder alone does not interrupt it.
- Close the heart menu on the map. Finish any Movie night preset edits on the room panel.

Choose **No photos for now** in the photo settings to pause all screens and keep the folder for later.

## Heating by room

`custom:heating-history-card`

The last 24 hours, week or month of every room with a thermostat, as in the Home Map's [Climate](#climate). The line below the rooms says
what it is the average of: 15 minutes in a day, where each reading counts for as long as it lasted. Rooms with a `valve` also show how
far the radiator was open. A room without a sensor of its own shows only what its thermostat reads now. Tap a room to open it. The history refreshes every
five minutes.

The dial distinguishes the current reading from the target and emphasizes the target while dragging.
On every card, a thermostat that keeps a range shows both ends. − and + move them together, and the ring moves the end
nearest to your finger.

## Films

`custom:movie-night-card`

How bright the home's film lamps are now, buttons for the film and the break, and the player while something is on. The
button of what the lights are set for is lit. Opening it never changes the lights. The lights need [a script and two helpers](../home-assistant/README.md#films) in Home
Assistant, and `lamps`, `script` and `saved` in [`films`](settings.md#films).

Without them the menu only shows the film, which takes no more than `films.player`. A film is on while its player plays, waits or loads, and the TV isn't off. A TV that
only says that it is on counts too, until the player has been paused for three hours. Plex can say for ever that it plays, so there the TV has to show Plex.
With several TVs it is the one in `films.tv`, or the only one in the room for films. Else any of them may show it. Neither music nor a podcast is a film. When nothing shows, the menu says why: nothing is on, the player is offline, or it plays and the TV is off. Pause, Stop and the others are only there when the player can do them.

- **Film** and **Intermission** set the lights. The first of them saves the lights as they were, and **Restore** brings
  them back. Restarting Home Assistant or reloading scenes clears what was saved.
- **Follow** switches whether the lights follow the player. It shows once the lights are set. Film turns it on. Choosing
  Intermission by hand turns it off. Turning the TV off restores the lights either way.
- **The lights now** says how bright each group is at the moment. That is not what a preset would make of them.
- **Edit presets** changes the levels, if there is a helper that keeps them. Each group needs its own ID.
  If the two presets together exceed the helper’s limit, the draft stays open and shows the size it needs.

Without `films.artwork` the levels are drawn as bars. An SVG drawing there can use `var(--<lamp>lit)` and
`var(--<lamp>glow)`, from 0 to 1, for each lamp's ID.

### New to watch

With the module `plex`, the menu says what there is to watch while no film is on:

- **Continue watching:** up to six that somebody is in the middle of, or whose next episode is waiting. An episode has its series and number below its picture. Without any, the row isn't there. New in 3.2.0.
- Each viewer has a separate shelf. Without a viewer ID the browser keeps no posters or titles across reloads.
- **New to watch:** six posters, the newest films and series in turn. A series is there once, however many of its episodes are new, and not when it is
  in the row above. Plex doesn't tell Home Assistant when something was added.

A tap on one starts it on the TV, where it was left. The poster says so until the film shows: another tap on it does nothing, and one on another poster starts that instead. When the film shows, its
controls take the place of the posters. New in 3.1.0. Up to 3.3.0 it took two taps.

- **Automatic film lights:** with a toggle helper as [`films.start_lights`](settings.md#films) the menu has a switch beside the posters. While it is on, what is started here also gets the lights for a film, as
  **Film lights** would set them, once Home Assistant has accepted it. It counts for every screen. With a lamp that is offline the film starts and the lights stay as they are. New in 3.4.0.
- **It starts in the TV's own Plex app,** if `films.player` is the player of that app and Home Assistant can switch the TV to Plex. The TV is turned on first if it is off, and the app opened. That took
  5 seconds on one TV with the app in memory, and up to half a minute from off. It goes on when the menu closes, not when the page does or the screen goes dark: a wall panel
  needs [a script in Home Assistant](../home-assistant/README.md#films) for it, as [`films.start_script`](settings.md#films) (new in 3.5.0). If somebody turns the TV off or switches it to something else
  meanwhile, that counts. So lights that [follow the player](../home-assistant/README.md#films) follow a film from here too. New in 3.4.0. The app has to let other devices control it: where its own settings have **Advertise as player**, that has to be on.
- **To turn the TV on,** Home Assistant needs its own way to wake it, such as an automation with the trigger of LG's integration and a signal over the network.
- **Otherwise it starts through Cast,** where the TV has its Cast player under [`also`](settings.md#kind-tv). Any Cast player can show the library, but only the one of the TV for films gets a film.
  When nothing can start it, the menu says to turn the TV on. A film in the Cast player is on for the cards, and Stop closes the app. Lights don't follow it. With several TVs and none of them [`films.tv`](settings.md#films), nothing can be started.
- **The list and its pictures are ready before the menu opens.** The Home Map and the room panels ask for them soon after they open and then once an hour, unless the browser is to save data.
  The browser keeps the last list with small copies of the pictures, without any address or key. The menu shows them at once and asks for news when they are older than five minutes.
- **The pictures** come through Home Assistant, which has them only in full size: up to 2 MB each. Each browser loads one once and makes a small copy of about 15 KB. One that doesn't load leaves its title.
- **On a wall panel** both have the place of the drawing until the lights are set, with the first three to continue.

A newer poster tap supersedes an earlier start still waiting for a response.
Closing the menu lets the selected film continue starting. Changing accounts, permissions, connections
or the resolved home stops further playback and lighting commands from the pending browser operation.
An unrelated room change keeps preset edits open. If the levels helper or lamp groups change, cancel and reopen before saving.

Another app can have a shelf too, with [a module](devices.md#writing-a-private-module).

## Home health

`custom:home-health-card`

Lists what is offline, low on battery or silent, by device. It is behind [the heart](#the-heart) of the Home Map, which has the number of findings
that need attention. For a home without a map there is the card. It starts with what needs attention, or else with what only needs a look. Each new visit starts with the most urgent populated group. Empty groups stay hidden.
Choose a group by its count and name. With just one group its name appears above the list.
Expand any number of rows for their next steps and **View history**. **Technical details** lists each entity
and opens its history. Administrators can ignore a finding below these details. The change applies throughout the home.
**About these checks** explains the scope. Unavailable checks stay visible even when nothing needs attention.

- **Needs attention:** complete outages of 15 minutes or more, low batteries (20% or a low flag; thermostats and radiators can have
  [another level](settings.md#home). What is charged isn't one of these: a car, the battery of the home, a robot, or anything on its charger), room temperature or
  humidity without a visible update for six hours, and automations whose latest completed run had an error. The history
  check covers seven days of the entities that are unavailable now. Traces depend on permissions and on how many runs
  Home Assistant keeps.
- **Review:** partial outages, media integrations and automations that are turned off.
- **Power off:** the controls of an appliance, only while its power is reported as off.
- **Ignored:** what an administrator chose to ignore in an expanded row, such as Christmas lights in a box. It isn't
  counted there or on the Home Map. Ignore applies to that kind of problem for everyone in the home. **Undo** reverses the latest ignore during this visit. An outage covers the device,
  while ignoring a low battery still lets you see a later outage. [Older entries](settings.md#home) cover all kinds.

No check changes a device or turns on an automation.

## Home settings

A faint number in an empty field shows the default. Enter a number to override it or clear the field to use the default again.

`custom:home-settings-card`

Administrators can open **Settings** behind [the heart](#the-heart) or visit `/home-cards` directly.
Keep this dashboard even if you always use the map. It [stores the settings](../config/README.md#where-it-lives)
and lets you repair them if the map cannot render.

- **New home** — [start with one room](setup.md#by-hand-start-with-one-room) or
  [draft settings from all areas](setup.md#draft-from-all-areas) and go through what is still to be decided.
- **With an LLM** — open **Ask an LLM**, review the request and select **Copy this for an LLM**.
  Add your goal and share it with an assistant connected to Home Assistant.
- **By hand** — [find a setting](#find-and-preview-a-setting), preview changes and [review the draft](#save-and-recover).
  Use **Advanced → JSON editor** for the complete document.

### Check your home

The report follows Home Assistant updates and pauses during edits to preserve your cursor.
Open dashboards also follow changes to units and time zone.

| Report | What to check |
|---|---|
| **Needs repair** | Missing entities, a changed robot map or commands pointing to a different appliance |
| **Offline now** | Devices that are temporarily unavailable |
| **Suggestions** | Unplaced lights, shared lights, devices to add and integrations with limited support |

**Next steps** links to the first repair and the first device to add. Validation errors appear first with their paths.
Expand the report below the plan for details. It also identifies items missing from the dashboards, including

- a device that only has readings, such as a meter, solar panels or an air monitor, with the tab where it could go
- a doorbell or anything else that only tells when something happens, and a player without a type
- the other cameras, valves or fans of a device that is on the cards, and its siren
- a device in the settings that is only in [the list of all devices](#the-heart), because it has no room, no place on the plan and no tab

**Add a device** lists items omitted from the report and explains why, including

- phones and trackers, remote controls, and what only tells its battery, which [Home health](#home-health) watches
- sensors that belong to no device, services such as the weather, and whatever is hidden in Home Assistant
- the options of a device: the switches of a lamp, a thermostat, a sensor that notices people or a hub
- a thermostat in a room whose own thermostat does all that it can, such as the radiator it drives

### Find and preview a setting

**Your home** shows the live floor plan. Tap a room to edit it, switch floors or choose **List** for rooms off the plan.
Select **Edit floor plan** to [move items](#the-floor-plan-by-hand). On a phone, use the bottom bar and **More**
for the tools shown beside the plan on wider screens. **Add** begins a new room, device, button or collection, puts a lamp, furniture, a door, a
window, a wall or a floor on the plan, sets up Movie night, and makes a dashboard.

**To change an order,** drag the handle beside a room, device, button, collection, tab or floor to its place. Near the edge the list scrolls along, and
Escape puts it back. With a keyboard use the up and down arrows on the handle. Or tap a handle, and then the one whose place it should have.
While you search a list there are no handles.

**Find a setting** searches names, hints, headings, fields and advanced tools. Press **/** to search and Escape to clear.
Back keeps your query. Saving or leaving Settings clears it. Search by the name of a room, lamp, device, button or collection, or try these shortcuts.

| Search | Destination |
|---|---|
| clock | **General → Language & time** |
| power button | **Rooms → Lights & scenes** |
| photos | **General → Idle photos** |
| JSON | **Advanced → JSON editor** |

Search results let you link lamps to room power and change the clock, language, main room and outside reading.
When picking an entity, search by name, room or ID. Matches in the same room come first.

**Previews never operate devices.** In a room, tap lamps to link them to room power. **Room off** shows what stays on.
Review lists **Lights excluded from the power button**. **Movie night** previews film and break lighting,
and **Background style** shows each sky by day, at dusk and at night.

**One draft spans all pages.** Fix missing or invalid fields before leaving a form. **Review** lists all edits,
including changes to defaults such as the main speaker. Follow a validation message or review link to its field,
compare before and after or undo an individual change. **Save** writes the whole draft.

| Form | What it does |
|---|---|
| **Rooms** | Pick an area to suggest lights and a thermostat. Manual choices survive area changes. Clear a sensor to use the area default. Drag the handles beside rooms to reorder them in lists. Open a room to edit its scenes or [alarm](#room-panel). Renaming preserves the ID. Removing a room also removes its plan geometry, lamps and references in buttons and robots |
| **Devices** | **Add a device** suggests a room, module and entities. Search by manufacturer, integration, class or unit. **Fill in what Home Assistant has** finds more entities. For a replacement, use [Replaced by another one](#another-machine-in-the-place-of-one) |
| **Floor plan** | [The plan to drag things on](#the-floor-plan-by-hand) |
| **Buttons** | What each button says and runs, its icon and colour, on which screens and [room panels](settings.md#actions) it is, whether it needs a second tap, and their order. One that is hidden everywhere says so |
| **Collections** | [Tabs and lists of your own](tabs.md#collections): their sections, with devices, buttons and links in the order you pick. It says what a card on another dashboard needs to show one |
| **General** | [Idle photos](#photos-when-nobody-uses-the-screen), language and clock, the main room and the one with the outside reading, the weather, which tabs the Home Map has and their order, the modes of the thermostats, and the settings lock. With a private module also [what it takes](devices.md#optional-contracts) |
| **Background style** | [Choose a sky](#background-style) for the whole home |
| **Movie night** | The menu for films: what plays them, and for the lights the script, the groups of lamps and how bright each is. [A blueprint](../home-assistant/README.md#films) makes the script, which has the same list of lamps: change both |
| **Texts** | Every text of the cards |
| **Replace an entity** | Another entity in the place of one, wherever the settings name it. What is most like the old one is first. With nothing in its place, only what can't be without it goes too, and the form names each of those: an alarm keeps its times without the helper for its lights. What Home health ignores stays with the old one unless you say otherwise. What is gone or offline has the button **Replace** in the lists above, too. It warns when the new one is a part of another machine than the rest of the device, and leads to [the whole device](#another-machine-in-the-place-of-one) |
| **Ignored problems** | Which kind of problem is hidden for each entity |
| **Make a dashboard** | A new dashboard with the map, or without a floor plan with the small cards for what the home has. It shows what will be on it first, and which rooms won't be, and changes no other dashboard. Everybody sees it, or only administrators. It can take it away again after a question, as long as nobody has changed it |
| **JSON editor** | The full settings as JSON, and [private modules](devices.md#writing-a-private-module) |

**Show what has no kind too** includes devices with readings only. The editor suggests a [generic device](devices.md#any-other-device)
with a main reading, up to four additional readings and a tab. It adds no switching controls.

**Ask an LLM** on a device previews its setup, capabilities and gaps. The request includes numeric readings and selected
state words such as “on” and “docked”. It omits arbitrary device text such as network names, places and times.

### Another machine in the place of one

**Devices**, the device, **Replaced by another one**. The list has what Home Assistant knows of the same kind and the settings don't name yet, the likeliest
first. Choose one, and look before you save:

- **Each entity before and after.** The device keeps its ID, name, room, icon, places and reminder of a finished load. Its other entities become the ones
  of the new machine that do the same. A plug or a helper that isn't a part of the old machine stays. A heater keeps its recording helpers and calendar, even if one needs repair.
- **What still uses the old one** in Home Assistant: its automations, scripts and scenes, each a link to where it is changed. The cards don't change those.
  Home Assistant doesn't know what reads an entity only in a template. When it doesn't answer, the page says so.
- **What goes,** because the new machine has nothing like it, or because it was only true of the old one, such as the place of a robot's map or the numbers for
  its private module. Each is named with what it was.
- **What becomes of its module:** another one, or your own that stays and was written for the old machine. Entities that only the old module read are named too.
- **What nobody can tell apart,** such as two buttons that both seem to pause it. None is taken until you choose one.

No command goes to either machine. **Keep the old one** takes it all back, and so does **Undo** after a save. When a device has parts of two machines, the
page says so under **Needs repair**, and either of them can be chosen here. Until then the buttons of the other machine are left out on every card, and so is
one that restarts the device instead of starting a program. What another device in the settings is, counts whatever it is called. One that isn't in the settings
is known by its state and its buttons. A plug, a helper or something that presses a button may serve any machine.

### The floor plan by hand

The plan looks as on the Home Map, and what is on it can be dragged with a finger or a mouse. The arrow keys, and the buttons with an arrow, move what
is picked by 6 cm. **Look closer** enlarges the plan around the selection up to 3.2 times. Drag empty floor or scroll with two fingers on a trackpad to pan.
Turn on **Pan floor plan** to drag anywhere, even over furniture or lamps. Turn it off to move items again. The zoom number shows all of
the plan again. **Undo** takes back a step at a time, and **Redo** brings it back.
On a phone **Larger drawing** folds away what can be set, and the enlarged drawing gets that room. The list to pick from, the handles, Undo and Redo stay.
What is too small for a finger, or lies below something else, is in the list below the plan, with its room: lamps and devices, furniture, rooms, doors and windows. What is
picked stays picked while you look closer, or change another part of the plan and come back. The light stays on as it is while something is dragged, and follows when it is let go. Nothing counts until it is saved.

| Part | What can be done there |
|---|---|
| **Lamps and devices** | Drag each to its place, or pick it on the plan or from the list for its name, its entities and all else. What is too close to another one for a finger is offered beside it. One that stands in another room than its own can be given to that room. **Not on the plan** puts the others there, in their room. A lamp can have bulbs in several places, have spotlights that each point somewhere, or be a light strip, a curtain has two ends, and a device may have another place for when the plan is turned. A door's sensor is where its door is. A robot that says where it is can be [lined up with the plan](floor-plan.md#a-robot-that-says-where-it-is) |
| **Furniture** | Add a piece and drag it. The one that is picked has a handle at each corner that resizes it, while the corner across stays where it is, and one in front of it that turns it. It says how large it is or how far it is turned meanwhile, and rests at each eighth of a turn. The arrow keys work on the handles too, a tap on the one in front is a quarter turn, and below the plan are fields for the exact width, depth and turn |
| **Rooms** | Draw a room, drag its corners or a whole wall, and its name. A wall takes along the rooms on both sides, the walls that end at it, and its doors and windows, unless you untick that. The size is there in metres |
| **Walls and doors** | Add and drag walls, railings, doors, windows and doorways. A door or a window stays on a wall wherever it is dragged |
| **Floors** | Names, symbols, colours, which way is north, and more floors. |

A home without a plan starts with how large it is, and gets its outer walls. [An LLM is still better at a whole plan](floor-plan.md): it measures in a picture.

### Save and recover

The editor pauses input during a save. The cards queue saves on the page and use Web Locks to coordinate
browser tabs where available. They check the dashboard before writing and verify it afterwards.
Home Assistant writes the entire dashboard at once. For simultaneous editors on different devices, use the
[optional server lock](../home-assistant/README.md#coordinating-settings-saves) or take turns.

A confirmed deletion clears the browser copy. During an outage, the cards show the last working copy with a notice if available.

- Changing viewers or losing administrator access closes the editor and clears its drafts and undo history.
- **Back** returns to the previous selection or page. When leaving an unsaved draft, choose **Keep editing** or **Discard**.
  The same prompt applies to Cancel, Escape and Close.
- **Cancel, Review and Save** stay in sight on every screen. What they are about scrolls above them, a mistake first.
- **Review** expands automatically for removals and changes to confirmation requirements. Expand long values for details.
- **If a save fails**, the draft stays open. If somebody saved first, choose **Take in their changes** to merge edits.
  Resolve overlapping changes. This includes changes to a room being removed and edits to the same translation or plural form. The merge identifies buttons by their targets and treats the whole list as one change if targets repeat.
- **After saving a room**, check the suggested card and dashboards. **Undo** restores the previous version until you leave,
  save again or someone else saves. There is no undo for the first save.

### Automations, modules and texts

**What automations do for the cards** checks the helpers and [automations](../home-assistant/README.md) for laundry, films, wake-up alarms and hot tubs.
It checks the recording automation separately from notifications. It can find a changed film player through the lighting script and a changed alarm time through the wake-up blueprint. A question mark means that nobody can tell, such as for a script of your own.
For films, **Filled in from the settings** has what the blueprint takes, to copy, until its script or automation works. The version of the cards is at the end of the page.

It also says which devices use a [private module](devices.md#writing-a-private-module), why one isn't used, and when the
project has one with the same ID. In the editor each has a box of its own.

**Texts** has every text of the cards, for administrators to correct in any of their languages. Search for what the screen says,
also with the name or the number in it, or open a part of the cards. For texts that change with a count, the numbers beside each
box show when those words are used. Change what is in the box and save. Open pages show it at once.
An empty box brings back what the cards say. A word that a device says and the cards don't know can get other words there too. All of it
is kept in [`texts`](settings.md#texts) of this home. [languages/README.md](../languages/README.md) says how to correct a text for every
home.

## Pages and small cards

These work on any dashboard.

| Card | Shows | Options |
|---|---|---|
| `custom:lights-panel-card` | Every light, by room | `room`: opens there. `glass`: `plain` for a [slow screen](#slow-screens) |
| `custom:fancy-hero-card` | The sky, weather and a greeting, with chips for what goes on | |
| `custom:fancy-washer-card` | An appliance, with its controls | `device`: which one, by its ID |
| `custom:fancy-climate-card` | Thermostat dials | |
| `custom:fancy-rooms-card` | Room tiles with their lights. A tap switches the lights that go with the room's power button | |
| `custom:fancy-vacuum-card` | A robot: start, or stop and go home | `device` |
| `custom:fancy-music-card` | A player, with the music library | `device`, `name` |
| `custom:fancy-devices-card` | Every device by room, what needs a look first, with what can be done there. New in 2.29.0 | `name`, optional [`collection` ID](tabs.md#collections) |

A card with `device` set accepts only an ID of the right kind. Leave it out to use the default. Home Assistant's list of cards has these with **Fancy** in
front of their names.

A robot’s action keeps its name on small screens. The button of a robot that is offline is disabled until it returns, and an appliance has none until then. A room's tile says
whether its light is on, off or offline. A tap that can't do anything says why at the bottom of the screen.
The greeting leaves out unconfigured weather and keeps the sky still when the browser asks for reduced motion.

The greeting's chips say how many lights are on, how the locks are, which doors are open, which appliances run or need you, and who
is home. Tap one for its details. Tapping an unlocked lock locks it, and to unlock one it opens Home Assistant's own dialog. A
finished load is marked as emptied with a second tap, so that nobody takes the reminder away who only wants to know more. It is the same on the room
panel.
Buttons have a lighter top edge. A coloured outline marks what is selected or on. The main action has a bright blue fill.
