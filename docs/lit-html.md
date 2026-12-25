# Moving the cards to lit-html

The cards were drawn as strings of HTML. They are moving to templates, by [lit-html](https://lit.dev/docs/libraries/standalone-templates/), one
after the other. [Why](decisions.md). This page says how, in which order, and how far it is. It goes when the last card has moved.

## While both are there

Every card is drawn by `draw` in `src/ui/html.ts`, which takes a template or a string. Nothing else may write into its shadow root: after that
lit-html would draw where nobody sees it. The tests check it. An element inside a card that a string drew can still be written into, as the
Home Map's parts do. An element that `draw` has drawn into can't.

A template also fits into a string, where it is its own HTML, with `${…}` and with `.join('')`. So a view that several cards share, such as the
icon, can become a template while some of its cards still are strings, and they don't notice. Any order works, and every step can be released. Where
something needs a real string, TypeScript says so.

## From a string to a template

| In a string | In a template |
|---|---|
| `${esc(name)}`, `title="${esc(name)}"` | `${name}`, `title=${name}`. With `esc` it is made safe twice, and shows as `Kid&#39;s` |
| `${list.map(…).join('')}` | `${list.map(…)}` |
| `${off ? ' disabled' : ''}` | `?disabled=${off}` |
| An attribute that is sometimes missing | `title=${text \|\| nothing}` |
| `<button ${attrs}>`, where `attrs` is `'data-a="x"'` | `<button ${attributes({ 'data-a': 'x' })}>`. A string is left out there, and nobody is told: the button does nothing |
| A part of an `<svg>` | `` svg`<circle …>` ``. With `html` it is there and doesn't show |
| A drawing without a name in it: furniture, the sky, the icons of the player | Stays a string: `raw(drawing)`, or `rawSvg(part)` for a part of an `<svg>` |
| `${esc(text) \|\| '&nbsp;'}` | `${text \|\| '\u00a0'}` |
| A text with a link in it | `sayParts('Read {guide}.', { guide: link })` |
| A choice of a `<select>` | `optionHtml` in `ui/option.ts` |
| What somebody types, picks or drags | `.value=${live(text)}`, `style=${live(look)}`, and for a text `<b .textContent=${live(text)}></b>` |
| `<style>` in `render()` | `static styles`. A colour that changes is a property: `style="--c:${colour}"` |

The names of views stay, also those that end in `Html`.

## What else has to change

A string makes new elements each time. A template keeps them, and compares with what it drew last, not with what is on the page now.

- **Listeners.** One that is added after each drawing is there twice after the second. Put one on the card's root, as for taps.
- **Text written by hand** (`textContent`) where a template fills something in: the next drawing fails, and the card says “Card error” until the
  update after that.
- **Attributes, classes and styles set by hand** stay when the next drawing is the same as the last one. A bar whose drag is cancelled would stay
  where the finger left it. The same goes for what somebody typed or picked in a form field.
- **A signature that is the HTML itself** says nothing any more. Such a card draws on every update, and lit-html finds what is different.
- **Spaces.** A line break between two parts of a template is a space on the page where they stand in a line, such as an icon before a word. In
  flex and grid boxes and between blocks it is nothing. The snapshots leave spaces between elements out, so they don't notice.
- **Transitions** run from what was there to what comes. When another room shows in the same place, its bar slides there from the level of the
  room before. Where that is wrong, lit-html's `keyed` makes new elements.

Two ways out:

- What a drag, a finger or a key changes gets its value with `live`: it is compared with the page, and not with the last drawing. Then no card
  has to know that somebody dragged something.
- What changes every second, such as the time of a song, is left empty in the template and filled in by hand, also right after a drawing.

| By hand today | Where |
|---|---|
| Listeners after each drawing | `room-panel/sliders.ts`, the search box and the pictures in `music/browser.ts` |
| Drags of a level | `ui/level-bar.ts`, `devices/light/brightness.ts`, `lights/controls.ts`, `films/movie-card.ts` |
| How far a film is | `films/player.ts` |
| The clock | `room-panel/index.ts`, `floorplan-panel/header-part.ts` |
| The reading of a chart | `climate/chart-reader.ts` |
| A card put into another | Movie night in `room-panel/index.ts` and `floorplan-panel/media-part.ts`, the laundry in `floorplan-panel/clean-part.ts`. A template takes the element itself: `${this.movieCard}` |
| A signature that is HTML | `laundry/panel.ts`, `cleaning/panel.ts` |

## The order

From small to large, so that each step brings something that the next one needs.

| | What moves | With it | |
|---|---|---|---|
| 1 | `ui/html.ts`, the base card, Fancy rooms | The icon, the bulb, a room's tile | Done |
| 2 | The other Fancy cards | The dial, the appliance, the robot, the player | Done |
| 3 | Settings with the page of texts, `ui/trouble.ts` | Form fields, links in texts | Done |
| 4 | Home health, Heating by room, Movie night, the laundry, the robot's pop-ups | The charts, a film's controls, the level bar | |
| 5 | The Lights panel, the room panel | A room's lights and the panel for one lamp | |
| 6 | The music library, the record player | | |
| 7 | The Home Map: the cards of the side panel, the room sheet, what lies over the plan, the page | | |
| 8 | What is left: strings in `draw`, the base card and `Drawn`, `keepMoving`, this page | | |

**The plan of the Home Map stays as it is.** It is built once, and `map-part.ts`, `badges.ts` and `robot-part.ts` then change only what is
different. That is what lit-html would do too, and it was measured in Firefox. Only its building, `plan-view.ts`, becomes a template, drawn `anew`.

## A step is done when

- No snapshot has changed, or only as intended. They are recorded in a form that is the same for a string and a template.
- No view that moved uses `esc`. The tests notice one that does, and a name that isn't shown as it is.
- `npm run test:behavior -- --webkit` passes too: what stays on the page now takes touches differently.
- The table above says so.
