# Finding and changing a setting

**Historical design proposal.** This extends the [menu proposal](menu-design.md) into the editors.
For current behaviour, see [Home settings](cards.md#home-settings). The first page now shows the floor plan
with a directory beside it and a shared draft across pages. Examples and walkthroughs below are fictional.

## A room's power button

Someone wants the reading lamp to stay on when they turn off the room. Today they have to know
where the room's power button is configured, then find the right checkboxes in a long form.
Give them two routes to the same place.

- Browse **Settings → Rooms → Living room → Lights & scenes**.
- Type **power button** in Settings. Pick **Rooms → Lights & scenes**, then the room.
  Open that section with the power button in view.

Here they have unticked Reading lamp. The ticks say which lamps go with the room. The words
on the right say what the lamps are doing now. Changing a tick never switches a lamp.

```text
  [←]   Settings  /  Rooms                                        [×]
        Living room
  ───────────────────────────────────────────────────────────────────
   Room details             │ Light or switch
   Living room · Indoor     │ [ Living room lights                  ⌄ ]
                            │ More lights                       0  ⌄
  ▌Lights & scenes          │
  ▌2 of 3 with room power   │ Room power button
                            │ [✓] Ceiling                         On
   Climate                  │ [✓] Wall lamps                      Off
   Thermostat · 2 sensors   │ [ ] Reading lamp                    On
                            │
   Presence                 │ Unticked lamps keep their own buttons.
   1 sensor                 │ ───────────────────────────────────────
                            │ Scenes to show first              2  ⌄
   Wake-up alarm            │ More                                 ⌄
   Set up                   │
  ───────────────────────────────────────────────────────────────────
  [ 1 change  ⌃ ]                                   [Cancel]  [Save]
```

**1 change** opens “Living room → Reading lamp · With the room → On its own”.
Picking that line returns to the checkbox. Ticking it again clears the change. With no changes
the bar says so and Save is disabled. If the last tick goes, explain that the room will lose
its power button and all lamps will still have their own controls.

### The same edit on a phone

```text
  [←]  Settings / Rooms          [×]     [←]  Settings / Rooms         [×]
       Living room                            Living room
  ──────────────────────────────────     ─────────────────────────────────
   Room details                   ⌄       Room details                 ⌄
   Living room · Indoor                   Living room · Indoor
   Lights & scenes                ⌄       Lights & scenes              ⌃
   3 of 3 with room power                 2 of 3 with room power
   Climate                        ⌄       Light or switch
   Thermostat · 2 sensors                 [ Living room lights        ⌄ ]
   Presence                       ⌄       More lights               0  ⌄
   1 sensor                               Room power button
   Wake-up alarm                  ⌄       [✓] Ceiling                 On
   Set up                                 [✓] Wall lamps             Off
                                          [ ] Reading lamp            On
                                          …more below…
  ──────────────────────────────────     ─────────────────────────────────
  No changes       [Cancel] [Save]        [1 change ⌃]    [Cancel] [Save]
```

At first the phone shows all the choices. Open the fields **under the row** and bring its
heading just below the header. Open another section to switch, or tap the same row to fold it.
Keep every edit when the section folds. The header and actions stay in reach.

## Settings

```text
  [←]  Settings                                      Configured    [×]
       5 rooms · 8 devices · 2 floors
  ───────────────────────────────────────────────────────────────────
   Needs repair                    1 ⌄   Offline now               2 ⌄
   Ask an LLM                                        Copy a request ⌄
  [ ⌕  Find a setting                                               ]

  Home                                  Appearance & behaviour
    Rooms                         5 ›     General                     ›
    Lights, heating, sensors, alarms       Language, clock, weather, tabs
    Devices                       8 ›     Background style            ›
    Add or change a device                Subtle weather
    Floor plan                    2 ›     Movie night                 ›
    Floors, furniture and lighting        3 groups of lamps
    Buttons                       4 ›     Texts                       ›
    Scripts and scenes                    Words on the cards
    Collections                   1 ›
    Tabs and lists of your own

  Maintenance                           Advanced                      ⌄
    Replace an entity               ›     JSON editor · Copy all settings
    Ignored problems              2 ›
    Make a dashboard                ›
  ───────────────────────────────────────────────────────────────────
   Suggestions                                                     2 ⌄
   …automation checks, version and settings lock…
```

Keep the familiar four groups and order. Make the second line answer the question that helps
someone choose. Use the current style name for Background style, the lamp group count or **Set up**
for Movie night and **Draw your first floor** for a missing plan. Give counts a spoken noun
such as “2 floors”. Use the existing hints when a summary wouldn't help. Keep Add destinations at
zero. Hide Ignored problems when there are none. Copy all settings has a copy icon and no chevron.

1. Keep Saved and its actions, errors and last working copy notices first. With readable settings,
   show the inventory, then populated repair and offline rows. Stack at phone width. Open details
   across the full width, directly below the pair, in reading order. Keep paths, keys, counts of
   report lines, automatic opening of a single subgroup and **Replace** beside each applicable entity.
   Preserve the clean report. Never combine these counts with Home health.
2. Keep **Ask an LLM** first among editing tools. Expand to the selectable request with the guide and
   any repairs or mistakes. Copy exactly the preview on explicit request. Say if copying failed.
3. Keep search and the directory together. Below them keep dashboard results and removal questions,
   missing dashboard help, **Suggestions** with Add and **Put them there**, automation and helper
   checks, optional additions, version link and lock status or guide. Search leaves all of these in place.

### Search can land inside a form

Match translated group, page and hint as today, plus the headings and field labels of the sections
below. Match all words ignoring case and accents. Keep page matches, including combinations such as
“clock weather”. For a specific field match, show its path and use that more precise destination in
place of a duplicate page row. Combine matches in one section. Keep separate matching sections.

| Search | Result | After a tap |
|---|---|---|
| clock | General → Language & time | Show Clock, including the profile default |
| alarm | Rooms → Wake-up alarm | Choose a room, then show its alarm or Set up |
| second tap | Buttons → Confirmation | Choose a button, then show its confirmation setting |
| JSON | Advanced → JSON editor | Open the editor even if Advanced was folded |

Search only permitted tools and translated labels, never the home's values, reports or module code.
When search needs a room, device or button, let the person choose it. Keep Add and the full list
available. If a field depends on a choice, show that choice first. If it no longer applies, open
its nearest available group. A missing
target never creates anything. Keep the existing name, room and ID searches inside their own tools.

Announce the result count or **Nothing found**. Enter does nothing in search. Clear restores the
groups, Advanced's previous state and focus in search. Back restores the query, row and scroll position.
Clear the query on save, lost access or leaving Settings. Search and expansion never count as edits.

## One way to get around

- **Page.** Use Back, the path to the parent in small type, the current name as the title and the
  map's Close. The path names pages that can be revisited. Selecting Settings has the same safeguards
  as Cancel. On the standalone page omit Close and omit Back at the root. Preserve the map's return
  to the heart window and focus on the launching control.
- **Lists.** Use the directory's flat, divided rows with an icon, name and one useful line. A right
  chevron opens a page. A down or up chevron opens or folds controls in place. Keep Add above the list
  and put order controls there too when applicable. Empty lists say what to add. Searches leave the
  edited row visible, even when its name changes. A search has no handles: its next result isn't the next in the list.
- **Long forms.** At 640 px of usable content width, show a column of section names and summaries
  beside the active fields. Give it about a third of the space, 200–264 px, with a 24 px gap.
  Open the first section unless a search, issue or review line selected another. On a narrower card
  use the phone layout above. New items always open at the first required choice. Short forms use
  the full width. Preserve the active item, section, cursor, focus, draft and visible error on resize.
- **Lists that share a draft.** In Devices and Buttons use the left column for the items themselves,
  with the chosen item's fields on the right. On a phone expand an item inline. Within the item use
  short labelled groups and disclosures. Never squeeze in a third column. Mark each edited row with
  a pencil and accessible “Changed”. Mark errors with a warning icon and words, even when folded.
- **Fields.** Give the control a permanent label. Distinguish a chosen value from an inherited one
  such as “From area · Hall sensor”. Show the effect of clearing it. Keep units beside numbers.
  Keep optional setup, removal, ordering and More beside the group they affect. Open More for a
  matching search or error. Explain consequences beside the choice, especially for other rooms.
- **Pickers.** Show name, state and full ID. Open search directly under the chosen value. Retain
  area-first ordering, switches, other matches, less likely entries, special choices, clear where
  allowed, missing IDs, valid typed IDs and helper links. Keep the result limit, remaining count
  and distinct empty and no-match messages. Return focus to the field on selection. Icons keep
  both the visual chooser and typed name.

## Where each control goes

The [settings reference](settings.md) remains the field list. The groupings below describe the
presentation. Keep conditions, defaults, validation, names and identities in the existing editors.

### Home

**Rooms** shows the icon, light and thermostat availability and any “not on the plan” note.
Keep **Add room**, **Order of the rooms** for two or more rooms, a handle to drag for
all lists, and Cancel. A room and its order page each have their own draft.

| Section | Contents |
|---|---|
| Room details | Area first, name and icon. Outdoor choice reveals roof and railing height. Preserve area suggestions for new rooms, explicit overrides and the room ID on rename. Separate **Take the room out** at the end with **Keep the room** and all effects on plan, lamps, buttons and robots. Devices stay |
| Lights & scenes | Light or switch, shared light and area notes, additional lights, which lamps follow the room's power button, favourite scenes with names and icons, scene prefix in More. Keep a single excluded lamp available to put back. Hide the list when the only lamp is already included |
| Climate | Thermostat, temperature, humidity, radiator valve in More and shower steam. Keep sensor inheritance and other-area notices |
| Presence | Sensors that notice people, with the rule that any one can indicate presence |
| Wake-up alarm | Setup guidance, time and switch helpers, optional separate weekend pair, curtain and light helpers, brightness and duration. Show setup status here. The actual alarm time stays on the room panel |

**Devices** shows kind, room and state. Add opens **Found in Home Assistant** with search and the
remaining count, followed by manual choice of any applicable kind, including Anything else. Preserve
prefill and direct Add from Suggestions. In the editor use **Name & room** for name, icon and room,
**Connection** for the main entity and module, then the kind's own controls. Keep every
[kind's fields](../src/features/setup/fields/device-labels.ts), module roles, custom entities, automatic
fill, robot room numbers and maps, plan placement guidance, More, reorder and Delete. Review the
effect on Movie night when removing its TV.

**Buttons** shows what runs and where it appears, including **Hidden everywhere**. Group name, short
name, icon and colour under **Appearance**. Follow with **Action** for script, scene or every light off
and the completion message, **Confirmation** for a second tap, then **Where it shows** for the map,
room panels and room restrictions. Keep Add, the handles and Delete. A preview never runs the action.

**Collections** uses the same list. Group name and icon under **Appearance**, then **Where it shows** with the tab of
the Home Map and what a card elsewhere needs, then its sections. In each, devices and buttons are picked from what the home has
and keep the order in which they are put. IDs come from the names and are never asked for. Keep Add, the handles and Delete.

For example, a change to confirmation matters even after opening a different button. The change
list opens by itself when confirmation changes. The person can fold it to keep working.

```text
  [←]  Settings                                                        [×]
       Buttons
  ───────────────────────────────────────────────────────────────────────
  [+ Add a button]                                              4 buttons

    Good night             ✎  │ Appearance                                ⌄
    Scene · Room panels       │ All lights off · Bulb icon
                              │
   ▌All lights off            │ Action
   ▌Every light off · Map     │ [ Every light off                       ⌄ ]
                              │ Message after running
    Morning                   │ [ Use the button name                     ]
    Script · All screens      │
                              │ [✓] Needs a second tap
    Cinema                    │ Where it shows                            ⌄
    Script · One panel        │ On the map
                              │ Order & removal                           ⌄
  ───────────────────────────────────────────────────────────────────────
   Good night · Needs a second tap                         Yes → No     ›
  [ 1 change  ⌄ ]                                       [Cancel]  [Save]
```

Show the affected button's name even if several buttons run the same script. Keep the existing
rules for comparing and merging those lists. Show the whole list when a change cannot be
attributed to one item. Never jump from a review line to a different item at the same position.

**Floor plan** uses the space for the drawing. Keep the floor selector when needed, the five named
modes, step Undo and both zoom controls above it. At 800 px of usable width put the selection's
controls beside the drawing, otherwise below it. Keep the item name, alternatives for overlapping
marks and movement arrows together. Use the existing mode selector when it fits and a labelled
choice of all five modes when it doesn't. Never scroll sideways to discover a mode.

| Mode | Reachable from the selection or its list |
|---|---|
| Lamps and devices | Unplaced items, change room, lamp fields and shapes, cover ends, door sensors, alternate positions and robot alignment |
| Furniture | Add, choose symbol, size, turn, mirror, move, duplicate and remove |
| Rooms | Draw, select, move corners, walls and labels, connected edges and openings option, dimensions and room properties |
| Walls and doors | Walls, railings, doors, windows and doorways, endpoints, panes, hinges and swing |
| Floors | Names, symbols, finishes, orientation, artwork, scale, detail and adding floors |

Keep the [drawing interactions](cards.md#the-floor-plan-by-hand), including a first floor from
dimensions, starting in Rooms on an empty plan, pan while enlarged, keyboard and 6 cm nudges.
One drag is one step. Step Undo changes the draft. Save covers the entire plan.

### Appearance & behaviour

| Page | Layout and choices |
|---|---|
| General | **Language & time** has language, clock, profile defaults and time zone. **Home Map** has main room, tabs with visibility and order, and guest switch. **Weather** has outside room, weather and official warnings. **Lights & climate** has separate light names and thermostat modes. **Room panels** has both page destinations. **Settings lock** has the coordinating script. **Module settings** has what private modules take, only in a home that has one. Keep rare controls under the relevant More |
| Background style | Show all four labelled sky samples in the same light. Mark the choice with a radio and edge. Explain the motion of each and name the four surfaces affected. Preserve implicit Classic when reselected |
| Movie night | Keep blueprint and Set up. **Playback** has name, room, TV, player and module. **Lighting** has script, saved scene and groups with stable identities, icons, lights and both brightness levels side by side. Keep the script list reminder. **More** has level and mode helpers and artwork. Separate removal at the end |
| Texts | Keep language and search together above Your own words. Load groups as they open. Retain searches with substituted values, result limit, device wording, plural examples, placeholders and blank to restore. Show the original beside each edit and keep the cursor steady |

### Maintenance and Advanced

| Page | Layout and choices |
|---|---|
| Replace an entity | Stack **Current entity**, **Used in** and **Replacement**. Start with missing, offline, then other entities. Keep preselection from a report. Show likely matches first, search and all other candidates. Separate removal from replacements and name everything that would also go. For each ignored issue default to keeping it on the old entity. Also offer moving it when replacing, or dropping it |
| Ignored problems | One row per entry with name, full ID and problem choice. Keep every issue type, the warning for all kinds including future problems, and the choice to show problems again. Keep changed rows until Save |
| Make a dashboard | Preview the name, map or small cards and omitted rooms. Explain who can see it beside the administrators-only checkbox. Use **Make the dashboard** and Cancel. Keep Open, removal confirmation, recheck for changes and fallback to All dashboards. Existing dashboards stay untouched |
| JSON editor | Keep draft questions, full settings text, format errors with paths, separate private module boxes, module name rules, Add and empty-to-delete warning. Keep **Copy** for the draft alongside Cancel and Save |
| Copy all settings | Immediate copy of the stored document, with success or failure feedback. Opening Advanced or searching never copies |

## Review, leave and recover

Keep one action bar per editor. A change count always covers **the entire draft**, including other
sections, filtered items and floors. Use the same changes that the review lists. Opening a section
doesn't save, reset the draft or add a Back step. The room chooser and other lists without edits
need no Save. Dashboard creation has its own action.

| State | What the person sees and can do |
|---|---|
| Changed | Expand the count above the bar for each place and the old and new values. Preserve room-specific wording, plan moves, expandable long values and Show more. Open automatically for removals and changes to second-tap confirmation. Keep those first. Link to the field when it still exists |
| Invalid | Explain beside the field. Add a link to the first problem above the count. Reveal its item, section and More before focusing it. Preserve all errors and paths. Never enable Save while invalid |
| Leaving | Back, Escape and browser Back unwind a page at a time. Cancel returns to the directory and Close exits the window. Guard every route that would lose edits, including backdrop dismissal, with **Keep editing** focused and **Discard**. Return to the exact control or the nearest surviving row |
| Saving | Announce Saving, freeze controls and prevent closing or duplicate writes. Preserve all [save and lock safeguards](cards.md#home-settings). Keep the draft, reason and recovery actions on refusal |
| Changed elsewhere | Keep **Take in their changes** and compare Yours and Theirs only for conflicts. Keep both existing choices, nonconflicting changes and the review before saving again |
| Saved | Return to Settings and keep the map window open. Preserve the result, room preview, dashboard links or creation and card copy, OK and guarded Undo. Keep first-save guidance and Change the room instead of Undo where applicable |

### Access and recovery

Preserve the [existing access and recovery states](menu-design.md#access-recovery-and-editors).
Residents retain readable reports on the standalone page. Editing, copying and directory search
stay restricted to administrators. Keep the three first-setup actions in order. Invalid settings
retain all paths, request, JSON editor and copy without a detour through Advanced. Loading, cached
and unreachable states never imply a clean report. Keep live refresh out of an open editor.

## Fit and accessibility

Use the [shared visual rules](menu-design.md#shared-visual-rules) and the existing window sizes.
Keep one navy surface with divided rows. Use the shared blue tint and a visible marker for the
chosen section, quiet icons for context, amber for attention and sky fill for the primary action.
Keep the 19 px embedded title, 26 px standalone title, 15 px labels and 13 px summaries at normal
scale. Allow every line to grow, including translated controls, IDs and review values.

Use real 44 px minimum targets. Give each row one target. Keep actions outside disclosure triggers.
Use keyboard-operable buttons with expanded or selected state and labelled groups. Announce changes
and errors in words. Respect reduced motion. Loading or selecting a row must never execute a device
action. All new labels, summaries, counts and accessible names follow the [language rules](../languages/README.md).

Use available card width for layout. Below 640 px stack the directory groups. Below 480 px let
status and review take their own line. Preserve the full-screen phone and short landscape window,
safe areas and an unobscured focused control above the keyboard. Let the body scroll between the
header and action bar. An expanded review belongs in that scrolling space. At short heights let
the header scroll away before sacrificing space for a field and its error.

### Walkthroughs for design review

- On a narrow phone, find **alarm**, choose a room and add the weekend helpers. Fold the section,
  reopen it through an error and try Back. Keep editing must return to the draft. Discard and go
  back through Rooms to check that the original search survived.
- In a home with many devices, change two items, filter to one and review both. Remove an item and
  check that its consequences are visible before saving. Repeat with a button's confirmation.
- In a one-room home without a plan, start a floor. In a multi-floor home, move a lamp, change
  floors and undo a step. Check every mode by keyboard alone.
- Follow a repair into Replace, compare removal with replacement and return to the open report.
  Check the same page without administrative access and with unreadable settings.
- Read the directory, longest picker and refusal message at 320, 390, 640 and 920 px, in short
  landscape and with enlarged English and Icelandic text. Every action must remain reachable.
