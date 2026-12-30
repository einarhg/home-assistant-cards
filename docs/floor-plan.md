# From a picture to a floor plan

Build [`plan`](settings.md#plan) from a scaled image, or [draw it in Home settings](cards.md#the-floor-plan-by-hand).
Use the [studio](../config/studio/settings.json) for one floor or the [townhouse](../config/townhouse/settings.json) for two.
Keep the source images and previews in `config/local/`.

1. Match each floor's `rooms` keys to existing [room IDs](settings.md#roomsroom). Give each floor a unique ID.
2. [Calibrate the image](#coordinates), then [draw and validate](#the-steps) each floor.
3. If needed, [align a vacuum](#a-robot-that-says-where-it-is) or add [custom SVG artwork](#your-own-drawing).

## Coordinates

x goes right and y goes down, like in a picture. **One metre is 85 units**, unless `units_per_metre` says otherwise.
Keep 85: labels and buttons are made for it. Outer corners start at about 40, 40, so walls have room to be drawn.

To go from the picture to the plan, measure in pixels:

- `pixels_per_metre` = the pixels of a length you know, divided by its metres. Check it with a second length.
- x on the plan = (x in the picture − x of the origin) × `units_per_metre` ÷ `pixels_per_metre`. Use the same formula for y.
- The origin is the pixel that becomes 0, 0: a little left of and above the home.

For a local preview, add one entry per floor ID to `pictures.json` beside `settings.json`. Place the image in that folder. It has to be a
PNG, JPEG or WebP: save a PDF or SVG as one of those first, and measure in that one. `npm run plan` then draws the plan
over it:

```json
{ "ground": { "file": "ground.png", "pixels_per_metre": 52, "origin": [96, 74] } }
```

## The steps

Run `npm run plan -- local` after each step. Review `LOOK AT` messages and `config/local/preview/<floor>.png`.
Check room areas, overlaps and lamp positions. Skim the list of rooms missing from the plan for unintended omissions.

1. **Outer walls.** One list of corners, all the way round, closed by the first corner again. Draw the middle of the
   wall. Walls can have any angle.
2. **Rooms.** Each room's `outline`, corner by corner. Neighbours share their corners exactly. Open areas such as a
   kitchen in a living room are still a room each, without a wall between them. Compare each size with the number on the
   map: within 5% is good.
3. **Inner walls.** Lists of corners, right through every door and window.
4. **Openings.** Each door, window and gap, with its two ends *on* the wall. The wall is cut there by itself. A door has
   a `hinge` (`from` or `to`) and a `swing`: stand at `from`, look towards `to`, and say to which side it opens. A `gap`
   is a doorway without a door. Interior doors are 0.8 to 0.9 m wide.
   A window with several panes has `posts`, each a point on it: a sun that is not low draws their shadows on the floor.
5. **Outside.** A balcony or garden is a room with `outdoor: true` in `rooms`. Its open sides are `walls.railing`. With a roof or another
   balcony above it, it is `roofed`, and `railing_height` is how high a solid railing is. The sun comes in between the two.
   [Rain, snow and lamplight](cards.md#what-it-is-like-outside) reach its floor.
6. **Lamps.** Where they hang, with their light entities. `glow` is how far they shine: 250 for a ceiling lamp, 110 for
   a small one. Lamps you can't place from the map: put them where they make sense, and ask. Keep them 60 units apart,
   so a finger finds the right one. A lamp that isn't in one place still has one button, `at`. Its light comes from one of these:
   - `spots`: where each bulb hangs, for a few that are switched as one. `glow` is how far each of them shines.
   - `beams`: spotlights, which shine in a cone instead of all around. Each bulb of a fixture has one, with where it hangs (`at`) and what it
     points at (`to`): `{ "at": [190, 400], "to": [110, 330] }`. Only the direction of `to` counts, and `glow` is how far they shine. With as many
     as `lights`, in the same order, each has the level and the colour of its own bulb. Ask where they point: no map shows it.
   - `strip`: the corners that a light strip runs through, about 10 units off the wall it is on.
   - `string`: the SVG path of a string of lights. Without `glow` only its bulbs are drawn.

   `hide_bulbs: true` leaves all of these undrawn, and keeps their light on the floor and the lamp's button in Lights.
   Home Assistant doesn't know the colour of a lamp on a plug. `colours` says it, and the bulbs of `spots` take turns in them.
   A Christmas tree is the [symbol](settings.md#symbols-for-furniture) `christmas-tree` in `furniture`, and a lamp with `spots` on
   its branches, `colours` and `twinkle: true`. The [townhouse](../config/townhouse/settings.json) has one. `hide_offline` hides
   the lamp once its plug is put away, but not the symbol: take that out by hand.
7. **Labels** near the bottom of each room, away from lamps. A plan that is wider than tall is turned on a phone, and one that
   is taller than wide on an unfolded phone and on a wide screen: `label_portrait` moves a label that would then lie on another one. The cards keep a label
   inside its room where it fits, and [split long names](cards.md#phones-folding-screens-tablets-and-large-screens) where rooms are small.
8. **Devices.** `at` in each device, inside its room. For a robot it is the dock. A TV with `turn` is drawn there, `width` wide, and
   lights the floor in front of it while it is on. 0 faces down the plan, 90 to the left, 180 up and 270 to the right, and one
   across a corner is between two of them.

   A curtain or a blind has a `line` instead: `[x, y, dx, dy]`, from the wall where it stays to where it ends when closed, about 20 units
   off the window's wall. Of two that meet, each has its own line, and they needn't meet in the middle: ask. Confirm which motor is on each side with the owner. Get permission before moving a cover. When its history in Home Assistant has nothing between "opening" and "open", say with
   `travel_seconds` how long that takes. `colour` is the colour of its cloth.
9. **Furniture.** Begin with what helps to recognise the room: bed, sofa, table, kitchen counter, bath.
   [The symbols](settings.md#symbols-for-furniture) are drawn round their middle, with their back at the top. `turn` is
   clockwise: 90 puts the back to the right, 180 to the bottom, 270 to the left. `mirror` swaps left and right before that.
   A `wardrobe` is as high as a door, so it stops light like a wall and throws it back. Place it where the closet really stands.

   Each is drawn for its `size`: a wide sofa has more cushions, and no corner is squeezed. When somebody knows the model, look it up: at the default scale,
   one centimetre equals 0.85 plan units. A model never gets a symbol of its own. For a missing shape, use the home’s [own drawing](#your-own-drawing). Offer a reusable symbol separately.
10. **Floors.** `flooring` gives them their `colour` in good daylight, such as `#c4a27a` for light oak. `boards` draws wooden boards on them
    that run `across` the plan or `down`. A room can have `tiles` instead, of the colour it says, or stay `plain`.
11. **`north`:** degrees clockwise from the top of the plan to north. The sun comes in through the right windows only
    if this is right.

Several floors are several entries in `floors`, from the lowest up. A room is on one floor. The stairs are drawn on
both. **Give each a symbol in `short`,** such as `G` and `1`: a letter or a digit. Its button on the Home Map has that instead of the
`name`, and the narrower the buttons are, the larger is the plan. Screen readers still say the name.

Show the preview to the person before you go on. They see at once what you can't.

## A robot that says where it is

By hand, pick the robot on [the plan in the settings](cards.md#the-floor-plan-by-hand), and press **Line it up**: drag the green circle to where the
robot stands, press the button, and do the same with the robot in two or more other places.

With this repository: some modules read the robot's place on its own map. To line it up with the plan, take three or more places that you know
on both, not on one line: the dock, and the robot standing in two far corners. Then:

```sh
npm run plan -- robot 0,0=350,240 2150,-480=398,455 -900,3100=40,150
```

Each pair is x,y on the robot's map, then x,y on the plan. The result goes to `map.matrix` of the robot. A fourth place
shows whether one of them is wrong.

When the robot makes another map, its places and the numbers of its rooms change. Set `map_id` of the robot to the map that these
were made for: the page `/home-cards` says which one it has now. Then the cards warn when it is another.

## Your own drawing

`artwork` of a floor is an SVG drawing in plan coordinates, drawn under the lamps. In a folder it is a file of its own:
`<floor>.svg`. Start each `<g data-layer="…">` on a new line:

| Layer | For |
|---|---|
| `defs` | Gradients and patterns for the others |
| `furniture` | Drawn with the symbols |
| `tv` | Only for TVs without [`turn`](#the-steps), which the cards don't draw: a line `class="tv"` that glows while any of them on this floor is on, and `id="tvl"` for the light on the floor |
| `tub` | `id="tub"` and `id="steam"`, shown while a heater on this floor is on. A [manual-reset heater](cards.md#home) drives steam only when heating alone on its floor |
| `shower` | `id="shsteam"`, shown while somebody showers in the room with `shower: true` |

A drawing without layers is all furniture. Nothing in it may run code or load anything: the check refuses scripts, links,
event handlers, and addresses outside the drawing.

These classes give your lines the look of the symbols, and change with the plan's views:

| Class | For |
|---|---|
| `f` | The lines of furniture. A second class changes them: `solid` fills the shape a little, `thin` draws finer lines, `seat` is a seat, with clearer lines, `rug`, `plant`, `pot`, `knob`, `bbq` a grill, `bars` its warm bars, `ghost` something that isn't always there. The light and the colour of the room show through all of them |
| `f` with `base`, `top`, … | What the symbols are made of, from the floor up: `base` the dark bottom of a piece, `top` a hard surface, `wood`, `pad` what is thick, such as an armrest, `soft` a cushion, `hollow` a bowl, `rod` a handle or a tap, `glass`, `fine` the thinnest lines, such as grain, and the `fringe` of a rug |
| `soil`, `lf`, `vn` | The earth in a pot, a leaf and its veins |
| `tub` | The water in the layer `tub`. It is filled with a gradient `id="water"` from `defs` |
| `steam` | A group of up to three rising lines, over the tub or the shower |
| `shower`, `mist` | The group in the layer `shower`, and the shape in it that mists over |
