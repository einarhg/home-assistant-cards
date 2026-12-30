# Home health and Settings

**Historical design proposal.** The layouts, implementation steps and acceptance checks below describe the original proposal.
For current behaviour, use [Home health](cards.md#home-health) and [Home settings](cards.md#home-settings).
The settings landing page now shows the floor plan and keeps a single draft across tools.
See also the [editor proposal](settings-design.md). All examples are fictional.

## What to build

1. **Home health answers “What needs me, and what can I do?”** Show the problem beside each name. Open a row
   in place for the next step. Put the action that affects the whole home in a separate line with its consequence.
2. **Settings answers “Where do I change this?”** Give repairs and the recommended LLM request a short, visible
   place above a directory of tools. Replace the grid of equally prominent raised buttons with grouped, labelled
   rows. Someone looking for the clock can type “clock” and open General.
3. **Keep the current destinations.** Reuse the forms, checks, permissions, save logic, URLs and element names.
   Use the existing map window and Back stack. No extra dashboard, setting, service call, dependency or persistent preference.

## Layout at a glance

These sketches show the map window. An arrow to the right opens a page, a down arrow opens details in place,
an up arrow closes them, and ↗ goes to Home Assistant. The entire row is one target. Text in brackets is a control.

### Home health

```text
  ♡  Home health                                          [×]
     Live status · 7-day history
  ───────────────────────────────────────────────────────────
  [ 3 Needs attention ]   2 Review   1 Power off   1 Ignored

  ◉  Window sensor                            Battery 12%   ⌃
     Kitchen · 2 entities                         +1 more

     Replace or charge the battery.
     [View history ↗]    Open device ↗
     Technical details                                    ⌄
     ──────────────────────────────────────────────────────
     Ignore hides these problems for everyone
     in this home.                                 [Ignore]
  ───────────────────────────────────────────────────────────
  ◉  Desk lamp                                    Offline   ⌄
     Study                                             2h
  ───────────────────────────────────────────────────────────
  ◉  Evening lights                            Run failed   ⌄
                                                      34m
  ───────────────────────────────────────────────────────────
  ⓘ  About these checks                                     ⌄
  ═══════════════════════════════════════════════════════════
  ⚙  Settings                                               ›
```

The first row is expanded here to show its controls. Start with all rows closed. The first populated group
is selected. Opening the first finding takes one tap. An administrator can reach Settings without scrolling.

### Settings

```text
  [←]  Settings                                         Configured  [×]
       6 rooms, 12 devices, 1 floor
  ─────────────────────────────────────────────────────────────────────
   ⚒  Needs repair                                                 2  ⌄
   ⌁  Offline now                                                  1  ⌄
   ✧  Ask an LLM                                      Copy a request  ⌄

  [ ⌕  Find a settings page                                           ]

  Home                                Appearance & behaviour
  ▢  Rooms                         ›  ◇  General                       ›
     Lights, heating, sensors, an alarm   Language, clock, weather, tabs
  ▢  Devices                       ›  ◇  Background style              ›
     Add, change and take out             The sky behind the cards
  ▢  Floor plan                    ›  ◇  Movie night                   ›
     Drag things where they are           Lights for films
  ▢  Buttons                       ›  ◇  Texts                         ›
     Scripts and scenes for a tap         Every word on the screen
  ▢  Collections                   ›
     Tabs and lists of your own

  Maintenance                         Advanced                         ⌄
  ⇄  Replace an entity             ›     JSON editor · Copy all settings
  ◌  Ignored problems              ›
  ▤  Make a dashboard              ›
  ─────────────────────────────────────────────────────────────────────
   ✧  Suggestions                                                  3  ⌄
      What automations do for the cards
      …existing results…
      Version …                         …existing save lock guidance…
```

Each task keeps its current icon and help text, including the last three. Advanced previews its two action
names when shut. Put the report, request, search and everything following the directory across the full width.
The two columns are groups, each with its own rows. Follow the reading order below at every width.

### Narrow cards

```text
  ♡ Home health                [×]    [←] Settings                 [×]
    Live status · 7-day history           Configured
                                        6 rooms, 12 devices, 1 floor
  [3 Needs attention]   2 Review        ⚒ Needs repair            2  ⌄
   1 Power off          1 Ignored       ⌁ Offline now             1  ⌄
                                        ✧ Ask an LLM   Copy a request ⌄
  ◉ Window sensor                ⌄
    Battery 12% · +1 more              [ ⌕ Find a settings page       ]
    Kitchen · 2 entities
  ────────────────────────────────     Home
  ◉ Desk lamp                    ⌄     ▢ Rooms                       ›
    Offline · 2h                         Lights, heating, sensors,
    Study                                an alarm
  ────────────────────────────────     ▢ Devices                     ›
  ◉ Evening lights               ⌄       Add, change and take out
    Run failed · 34m                   …Floor plan, Buttons…
  ────────────────────────────────     Appearance & behaviour
  ⓘ About these checks           ⌄     …remaining groups in order…
  ════════════════════════════════
  ⚙ Settings                     ›
```

## Shared visual rules

Use the [house style](architecture.md#how-it-looks) from `src/ui/`. Measurements below are CSS pixels at normal
scale. Use `px(n)` for dimensions, `TYPE` for type and a real 44 × 44 minimum hit area, including after scaling.

| Part | Treatment |
|---|---|
| Window | One `PANEL` surface, `CARD` edge and corner. Keep the blurred backdrop and solid fallback. Use `INSET` (16) inside, 24 on cards at least 640 wide. No nested cards |
| Header | 44 minimum controls, 8 vertical padding, 12 gap. Embedded `TYPE.title` (19), standalone `TYPE.page` (26), weight 600. Keep the title left aligned and Close at the right edge |
| Rows | Transparent `.row` or `.li` with a 1px `EDGE` divider. Use an icon, flexible text and one trailing indicator. Directory rows at least 60 high, findings 68, disclosures 48. Allow growth |
| Type | `TYPE.words` (15) for names and actions, weight 550. `TYPE.small` (13) for descriptions, timing and counts. 1.4 line height, 2 between lines, 20 before a group, 8 after its heading |
| Colour | `TEXT` for names, `SOFT` for context, `FAINT` for quiet icons, `SKY` for selection and navigation. `WARN` for attention and repairs. Keep danger red for existing danger states. Use words as well as colour |
| Interaction | Use shared `.btn`, `.btn.quiet`, `.btn.round`, `.btn.go` and `.pick` unchanged. Blue fill belongs to the primary action such as Save or Copy this for an LLM. Use the shared focus ring, press feedback and reduced motion behaviour |

Use **card container width** for content layout. Keep one DOM tree and natural tab order. Allow titles, status,
counts, IDs, help and action labels to wrap. Use `minmax(0,1fr)`, `min-width:0` and `overflow-wrap:anywhere`
where needed. Never hide a label behind ellipsis. At large text sizes allow controls to move to the next line.
Keep keyboard focus clear of sticky edges. Decorative icons are hidden from assistive technology.
Use a button for navigation, native `details` and `summary` for disclosures, and a single focus target
per row. Keep all actions in an expanded section outside its trigger. Enter and Space activate the focused control.

| Container width | Finding status | Group selector with four groups | Settings directory |
|---|---|---|---|
| Below 480 | Under name | 2 × 2 | One column |
| 480–599 | Right | 2 × 2 | One column |
| 600–639 | Right | One row | One column |
| 640 and up | Right | One row | Two columns |

## Home health behaviour

- **Window.** Set the health window width to `min(94vw, 680px)` and maximum height to 84dvh, with phone
  safe areas respected. Keep the header and administrator Settings row outside the scrolling `.inside`.
  Keep the existing standalone panel frame, with the findings column centred and capped at 680.
  Standalone Health has its own title and no map Close or Settings control.
- **Warnings take precedence.** Retain the map badge, gear, warning count, warning severity, text, detail and each
  destination. With warnings, title the window “Warnings · n”, then list warnings above a single Home health
  subheading. Retain `belowWarnings` suppression when there are only ignored findings or none, except for pending
  Undo. With no warnings, show the Health heading only once. Keep the history caption in Health's own shadow
  root, directly below the map header when that header supplies the title. No extra history request.
- **Groups.** Keep `attention → review → off → ignored`, existing labels and finding counts. Omit zero groups.
  Use the current `.pick` with count first, one pressed button and a visible selected edge. At 600 and up use one
  line, giving the first item extra room. Below 600 use two columns. With three items the first spans both columns.
  With one item show an `h3` with the same `data-filter`, heading and count. With none omit the selector.
  Respect an explicit selection while populated, otherwise follow `shown`. Reopening the map window starts fresh.
- **Findings.** Use a 36-wide tinted circle behind the existing 20px issue icon, a 12 gap, then name and
  area/entity count. Align the coloured status and secondary age or extra count on the right before a 20px chevron.
  Below 480 put status and its secondary value under the name, then metadata. Skip empty values and separators.
  Use `summary()` for battery precedence, power-off counts and issue wording. Retain sorting and grouping.
- **Expand.** Keep the native row button, `aria-expanded`, finding key and multiple open rows. Keep focus on
  the row and reveal its actions with nearest scrolling. Indent details to the name, flush left below 480.
  Put the short remedy first, then a standard **View history** button and quiet secondary actions. Show
  **Check appliance power** only with a power entity. Admins get **Open device** or **View traces** when a
  path exists. Preserve the current close-before-navigation behaviour. These actions never run a device.
- **Technical details** stays an inline disclosure with the full explanation where applicable and a link for
  every affected entity, including name, ID, value and applicable age. Below it, separate the admin-only
  **Ignore** button with a rule and its existing household scope text. For an ignored finding use **Stop ignoring**.
  Keep `toIgnore`, legacy IDs, pending write guard and failure feedback. After a successful Ignore show the
  current visit's latest **Undo** above the selector. If focus would disappear, focus Undo, otherwise the
  selected group button or first remaining finding. Keep the expanded state when a finding changes group.
- **Trust.** Keep **About these checks** at the end. Show pending or unavailable traces and history errors
  outside that disclosure above the results, including with zero findings. With unavailable history omit the
  normal history caption. With zero findings retain “Nothing needs attention” and the check limitations together.
  Never infer that every check ran. Retain the latest completed run explanation and the power-off exclusion.

## Settings behaviour

Keep the current settings window size, fullscreen phone/short-screen rules, safe areas, sticky header and
standalone `/home-cards` route. At the standalone root show the gear and title without Back or Close.
Keep the current state text in the header. Below 480 put it below the title. Keep inventory with the report.

### First page, in order

1. Keep the most recent **Saved** result and its actions visible at the top. Keep validation mistakes and
   last-working-copy notices ahead of normal tools. Only show counts and reports from a readable home.
2. Show inventory and the existing **Needs repair** and **Offline now** disclosures when populated.
   Put the icon and name on the left, line count and chevron on the right. Keep the single-subgroup auto-open,
   grouped locations, paths, keys, replacements and other remedies. Preserve the clean report when applicable.
   Settings counts are report lines. Health counts are findings. Never add the two together.
3. Keep **Ask an LLM** first among ways to edit, with “Copy a request” on the right. Opening shows the
   review instruction, selectable request and primary copy button. The preview and clipboard must match exactly.
   Keep the guide, repairs or validation problems and current copy failure handling. Nothing is sent automatically.
4. Show the search field and directory below. At **640 and up**, use two equal columns with 24 gap.
   Below 640 stack all groups. Group headings use `TYPE.small`, weight 600, in sentence case. Use 20px
   icons, a 12 gap and a right chevron. Keep `.tasks`, action IDs, icons and translated hints from `tasks.ts`.
5. Keep dashboard creation results, removal confirmation or missing-dashboard help, then **Suggestions**
   with Add and “Put them there” where available. Keep automation/helper checks, optional additions and
   the footer with version link and lock status or setup guide. These stay reachable during search.

| Order | Group | Destinations in display order, with existing `data-a` |
|---|---|---|
| 1 | Home | Rooms `rooms`, Devices `devices`, Floor plan `plan`, Buttons `buttons`, Collections `collections` |
| 2 | Appearance & behaviour | General `home`, Background style `background`, Movie night `films`, Texts `texts` |
| 3 | Maintenance | Replace an entity `replace`, Ignored problems `ignored` only with ignored settings, Make a dashboard `dashboard` |
| 4 | Advanced | JSON editor `edit`, Copy all settings `copy`. Use a copy icon for the immediate action, no navigation chevron |

### Find a settings page

- For administrators with the full directory, use one labelled search input with a magnifier, 48 minimum
  height and a Clear button when populated. Use `WELL` and the existing form field styling. Never autofocus.
  Use “Find a settings page” for the label and placeholder. Reuse “Clear [button]” and “Nothing found”.
- Match every whitespace-separated word anywhere in the translated group, title and hint together, ignoring
  case and accents. Reuse the normalization in `setup/texts.ts`. Read the same task definitions used for rendering.
  Search only permitted directory entries. No scan of settings values, reports, private code or entities.
- Filter in place in the same order. Omit empty headings. Show matching Advanced actions immediately.
  With an empty query restore the previous Advanced disclosure state. Leave all other sections alone.
  No matches shows “Nothing found” under the field. Announce a localized result count or empty state politely.
  Enter never starts an action. Clear keeps input focus. Retain the existing Back and Escape conventions.
- Treat the query as temporary view state. Preserve it across live updates and a trip to a form and back,
  restoring focus and scroll to the launching row. If the row disappeared focus the search field.
  Clear on successful save, loss of access or leaving Settings. Never mark the draft dirty or create a history step.

| New English key | Icelandic copy |
|---|---|
| Find a settings page | Finna stillingasíðu |
| `{n} result\|{n} results` | One `{n} niðurstaða`, other `{n} niðurstöður` |

### Access, recovery and editors

| Situation | Required behaviour |
|---|---|
| Resident | No map Settings row or admin actions. Standalone Settings keeps readable reports, admin guidance and footer. No editable controls, search, LLM request or copies |
| First setup | Preserve `firstStepsHtml()` including guide and the exact three actions in order. Copy this for an LLM, Start with one room, Draft from all areas. No regular directory |
| Invalid settings | Show mistake count and complete path/message list. Preserve the last working home notice when applicable. Admins get the request and directly visible JSON editor and Copy all settings. No search or ordinary forms |
| Loading or unreachable | Keep the current `statusHtml` and `buttonsHtml` branches, including cached-home behaviour. Never substitute a clean report for missing data |
| In any editor | Keep the existing heading, scrollable body and separate review/save area. Keep every field, picker, Add control, order action, plan mode, gesture, preview, text and module editor. Preserve per-form review where it exists |
| Leaving | Back goes one level, Cancel targets the directory, Close exits the window. Preserve the discard question, Keep editing focus, Escape, backdrop and browser Back handling. Restore the initiating control, including an action inside a disclosure |
| Saving | Freeze editing during writes. Preserve validation, change review, automatic opening for removals and confirmation changes, conflict merge choices, refusal with intact draft, previews, guarded Undo and first-save exceptions. The map stays open and refreshes behind Settings |

## Implementation sequence

1. Read [the project rules](../AGENTS.md), [architecture](architecture.md) and the relevant sections of
   [the card guide](cards.md#home-health). Keep `src/cards/home-{health,settings}/index.ts` as registrations.
   Leave `health.ts`, `watch.ts`, the settings schema, home store and form models alone.
2. In `src/cards/floorplan-panel/status-part.ts` and `status-styles.ts` adjust the shell. Keep `.to-settings`,
   the dialog lifecycle and the retained Settings instance. Apply the finding layout in
   `src/features/health/health-card.ts`. Keep `data-filter`, `data-key`, `data-entity` and action names.
3. In `src/features/setup/page/`, extract the unchanged first-page composition from `settings-page.ts`
   into `first-page.ts` in its own snapshot-neutral commit. The source file is already at 400 lines.
   Keep `formFor` intact. Define each task once in `tasks.ts`. Use
   `status.ts`, `llm.ts`, `back.ts` and scoped styles for their own sections. Scope new directory rules to
   the first page so selectors for editor rows, fields, disclosures and save controls do not change.
4. Keep query and Advanced state on the first page, scoped to each Settings instance.
   Intercept only the new search field in `hands.ts` before the generic `typed()` route, which can edit a
   module name. Use Lit's live input binding. Filter locally without re-running the home report per keystroke.
   Preserve `Back.remember` and the existing refresh pause during editing. Keep health and setup imports separate.
5. Localize new UI and accessible labels through `say` and `sayCount` per [languages](../languages/README.md).
   Update [the card guide](cards.md) when implemented. Document any new file responsibilities in
   [architecture](architecture.md). Keep the proposal separate from the description of shipped features.

## Acceptance checks

Use the [test workflow](development.md#tests). Add fictional scenarios in `test/fixtures/home-health.mts`,
`home-settings.mts` and the map fixtures. Extend the matching suites under `test/behavior/`, including
`status-window.mts` and `setup-forms.mts`. Keep existing assertions about actions, permissions and writes.

- [ ] Test zero through four groups, late findings, multiple expansions, a long ID, unavailable history,
      trace failure, power off, Ignore → Undo, Stop ignoring and a refused write. Navigation sends no service call.
- [ ] Test warnings alone, warnings with findings, ignored-only below warnings and pending Undo. Verify the
      title appears once, the badge count is unchanged and close/reopen resets the chosen group.
      In the warnings test with only Review, assert the labelled `h3[data-filter=review]` and visible row.
      Keep the pressed-button assertion for two or more groups.
- [ ] Reach every directory action. “clock weather” finds General, “JSON” reveals the editor, “zzzz” returns
      nothing. Clear and Back restore the list. Check translated hints, accents, custom wording, live updates,
      keyboard focus, no automatic copy and no change to the JSON module name or current draft.
- [ ] Test first setup, invalid, cached, unreachable, resident, administrator, repair → Replace → Back,
      suggestion → Add, preview/copy equality and dashboard removal protection.
- [ ] Test Settings → Rooms → room → edit → Escape → Keep editing → Save → close → reopen → Undo.
      Test Discard and refused or concurrent saves separately. Check focus returns to the map heart.
- [ ] Check standalone and embedded layouts at 320, 390, 480, 600, 640 and 920 CSS pixels, short landscape,
      large text, both languages, extended translations, keyboard, touch and reduced motion. No horizontal
      scroll, clipped names, unreachable actions or hidden focus. Include studio and townhouse.
- [ ] Run `npm test`. Inspect every proposed snapshot change before accepting updates and review the resulting
      diff. Run the WebKit and Firefox behaviour checks for the layout change. Use DOM and behaviour checks
      throughout. Do not compare screenshots, publish a release or change a live home.
