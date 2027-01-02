# Engineering quality standard

Version 1. The reference revision is `ed9c9b9d`. Record the exact candidate revision with every acceptance run.
Every gate must pass for an A+ grade. Keep synthetic, authenticated frontend and physical device results
identifiable in the evidence. Mark the grade provisional when a required run is outstanding.

## Reference measurements

The initial assessment reports 401 source files, about 40,000 lines, zero architecture findings and zero eager
runtime dependency cycles. It records 649 unit tests, 223 snapshot scenarios, fourteen cards, three example
homes and four languages. The gzip artifact measured 480,682 bytes. A cold monthly climate view added 175
requests and a warm return added zero. These are historical figures for comparison. Capture the physical reference
before optimizing. Use the fictional homes for all measurements.

From a clean Node 24 checkout, install locked dependencies with `npm ci` and install Chromium through Playwright.
Run the commands from the repository root and [retain their full output](development.md#tests).

| Command | Evidence |
|---|---|
| `npm test` | Unit and snapshot counts, desktop behavior and `test/out/compatibility-*.json` for the three example homes |
| `npm run test:architecture` | `test/out/architecture.json` with dependency edges, violations, runtime cycles and review candidates |
| `npm run test:coverage` | Unit line, branch and function coverage of executed first-party modules. Treat unexecuted modules as uncovered during review. The [weekly workflow](../.github/workflows/coverage.yml) also stores LCOV data once per run. |
| `npm run build -- --measure` | `test/out/bundle-composition.json` with esbuild's contribution per input |
| `node test/reproducible-build.mts` | Byte-for-byte comparison and SHA-256 of two clean builds with the same Node and locked dependencies |
| `npm run test:performance` | `test/out/performance.json` with the artifact checksum, fixture timings, climate requests and retained resources |
| `npm run test:accessibility` | Automated semantics and an offline page for physical checks |

Review dependency edges alongside a controller's entry points, associated state and cleanup paths. The architecture
report lists potential module-level state, including immutable data, and functions with at least twelve syntactic
decision points. These heuristics help select files for inspection. Inspect mutations through aliases and closures
as well. Import counts and complexity scores are review inputs. `countingVersion` in the report says how decisions are
counted. Before version 2, `&&`, `||` and `??` counted twice. Compare scores of the same version only.

### Windows fixture baseline

On revision `ed9c9b9d`, Windows build 26300 with an AMD Ryzen 9 5950X, 34.3 GB RAM, Node 24.11.1
and Playwright Chromium 153.0.8010.12 passed `npm test` and the synthetic performance check.
The production artifact was 1,347,820 bytes raw and 480,682 bytes gzipped. The snowy map's single
mount took 609 ms to its first fixture frame. Over 720 synchronous state updates the median was 37 ms,
p95 was 69 ms and retained heap grew by about 1.1 MiB from warm-up. The listener count stayed at 88.
The simulated cold month transferred 615,501 reply bytes with peak concurrency 13, and leaving that
view dispatched zero further requests. The fixture timing measures neither Android startup nor physical input latency.

## Where this stands

State on 2027-01-02. The Home Map still needs tablet measurements and the independent review remains open.

| Part | Done | Open |
|---|---|---|
| Baseline | Reports for architecture, performance, bundle and compatibility, with a synthetic baseline | The physical baseline on the reference tablet |
| State ownership | Viewer, connection and operation lifetimes in the store, private modules by home, one way to share climate, film and music reads and forecasts (`core/shared-work.ts`), viewer-scoped slides, checked poster cache entries and cancellation before downloads | Nothing known. [What lives as long as the page](#what-lives-as-long-as-the-page) is listed, and `test/lifecycle.mts` goes through 23 screens |
| Controllers | Checked settings actions, form navigation, pending edits, conflict decisions and persistence separated from feedback, Home Map floor and room selection, Back priority and lighting previews, Room panel page selection, one owner for each clock, [three change exercises](#change-exercises) | Nothing known. `test/lifecycle.mts` has the music, film and photo screens too |
| Correctness | Queued saves, lost replies, changed rights and replaced connections have tests | Nothing known. `test/outside.mts` draws all scenarios with nonsense from outside. Log lines hold no attributes, addresses of pictures, places or free text. A request to repair the settings names a mistake by its code and its place in numbers, and entity IDs, in the cards' own words. A request about one device has its names and settings, and shows all of it before it is copied. What comes late or from a replaced connection is in `test/behavior/in-turn.mts` |
| Performance | The size budget and the counts of requests are tested. Point samples and windows are compared. The [room panel on a wall panel](#room-panel-on-a-wall-panel) is measured | The room panel again with what was made faster, the Home Map on a tablet, and [24 hours](#24-hours-on-a-wall-panel) on that tablet |
| Production tests | Real frontends of the oldest and the pinned Home Assistant, with two accounts, account changes in one tab, two copies of one card and a module that fails and recovers, weekly coverage report, [fixed-seed cases and mutation trial](#step-4-test-evidence) | Ten full runs in a row |
| Accessibility | The automated check. Every made-up screen but the room panel's gone through for keyboard reach, visible focus, names, target sizes and 400% zoom, and what it found mended. Short trials by hand on 2027-01-01 with TalkBack on an Android phone and NVDA 2026.3 on Windows: no problems reported [Every criterion of WCAG 2.2 AA](#wcag-22-aa) | Long titles with wider letters, which the owner leaves as they are |
| Delivery | A pinned Node, GitHub's actions pinned by commit, builds that come out the same, checked links in the guides, round trips for older settings, dashboard options and modules in Chromium, Firefox and WebKit | Nothing known for the two historical examples |

Branch coverage of the unit tests reaches 90% in `store.ts`, `settings-io.ts`, `watch.ts`, `merge.ts`, `shelf.ts` and `earlier.ts`.
The focused `page-action.test.mts` run covers 100% of branches in `action.ts` and 94.44% in `navigation.ts`.
The seven cases in `editor-persistence.test.mts` cover 100% of branches in `persistence.ts`, including
retirement before a save and rejection of invalid module syntax before any request.

### Step 4 test evidence

The [earlier examples](../test/earlier.mts) follow the v3.2.0 appliance adapter and v3.6.1 module override
contracts. The [browser check](../test/behavior/compatibility.mts) selects the second appliance by ID,
checks its private status, renames a room in the editor, compares the entire saved document and redraws. Both examples passed in Chromium, Firefox and WebKit.
The [frontend trial](../test/integration/frontend.mts) now also changes accounts in one tab and exercises two
washer cards with a throwing module, a corrected module and recovery mode. It passed on GitHub on `fa233c7f`, on 2026.3.0 and 2026.12.3.

The targeted Node run covered 59 of 62 branches in `home/modules.ts`, 102 of 105 in `devices/registry.ts`
and 72 of 78 in `features/films/starter.ts`. All three cleared the branch target. It included the module, extension, film start, film shelf, source module,
inspection, settings and new module boundary tests. In a worktree under `test/out/`, explicitly pass
`--test-coverage-exclude=node_modules/**` and `--test-coverage-include=src/**/*.ts` to Node's coverage
runner. Check that the report actually names each file.

[Settings properties](../test/unit/settings-properties.test.mts) runs 160 cases each for merges (seed
20270101) and normalization (seed 7154793). A failure names the seed and zero-based case. The cases
exercise conflicting room names, independent device edits, revert, reserved IDs, transliteration,
collisions and printing and reloading the resulting documents.

#### One-off mutation trial

On 2027-01-01 an in-memory Node loader changed one expression at a time in isolated test processes.
No mutation runs in CI. Two ambiguous source matches were narrowed and the lock mutation that stalled
the competing-writer test was run against the missing-grant test alone. Only applied mutations with a
test result count below.

| Area | Detected immediately | Survived initially, then detected by a new test |
|---|---|---|
| Merge | Ignore the chosen side, suppress order conflicts, discard remote-only edits, accept duplicate list keys | Append an inserted room instead of preserving its position |
| Normalize | Ignore reserved IDs, ignore occupied IDs when naming an item, regenerate existing IDs, skip lowercasing | Convert ß to s instead of ss |
| Save | Skip the original-base check, skip the second dashboard read, ignore a denied lock, hide an unlock warning | Skip readback after success, drop dashboard fields outside the views and settings |

Twelve of sixteen changes were detected initially. All four survivors failed their new assertions on rerun.
The unchanged sources passed those tests. The trial tested these specific changes only.

### Room panel on a wall panel

Measured on 2027-01-01 with `test/device.mts` on a small wall panel: four Cortex-A35 cores (PX30), Android 8.1, WebView 129, 890 × 500 pixels at 1.5,
with [plain glass](cards.md#slow-screens). In milliseconds, median / 95th percentile. The candidate is the code of `f83dee11`.

| | v3.6.1 | Candidate | Budget |
|---|---|---|---|
| From opening the page until the card is drawn, 30 loads | 2277 / 2544 | not measured. `47f1d2b4`: 2311 / 2651 | none for this card |
| A finger touches until the first change is drawn, 37 touches | not measured | 52 / 129 | 150 |
| A tap until the lamp shows its new state | 349 / 531 | 333 / 530 | none |
| Opening a page | 361 / 413 | 329 / 412 | 500 |
| A drag until the bar follows | 78 / 138 | 74 / 144 | 150 |
| Handling new states | 83 / 109 | 49 / 83 | none |

Since then a page that was open before comes back instead of being built anew, the sky stays while pages change, and a slider is measured once for each
drag. On a desktop computer slowed down ten times, opening a page took 19% less time with the classic background (167 to 135 ms) and 38% less with a
weather one (245 to 153 ms), and a drag 15% less (27 to 23 ms). The panel itself hasn't been measured with these.

All 27 touches in which the finger held still became a tap. With frosted glass the time between frames is 151 ms instead of 17.
A button answers a press at once with a flash. The rest of a tap is mostly the browser's own layout and painting.

### 24 hours on a wall panel

Tried on 2027-01-01 and 2027-01-02 on the same panel, with its screen kept on, new states every two seconds and a page opened or closed each minute.
**Twice the panel's browser closed, after 266 and 103 minutes, and why isn't known.** The panel's own log wasn't read.

| | First run | Second run |
|---|---|---|
| Cards, background | `f83dee11`, classic | `d5bb7970`, weather |
| Ended after | 266 minutes | 103 minutes |
| Slowest of 120 frames, most of the time | 0.27 to 0.33 s | 0.25 to 0.35 s |
| The same before the end | up to 0.52 s in the last hour and a half | 0.57 s in the last report |
| Nodes, and the heap as the browser rounds it | unchanged | unchanged |
| Errors on the page | none | none |

The page of the second run would have said that it was hidden or closed in the ordinary way, and didn't. The same updates replayed quickly in Chromium
on a desktop computer, ten hours of them with the classic background and 109 minutes with a weather one, levelled off after the first minutes.
So no leak in the cards was found, and none is ruled out on that panel.

**The owner decided on 2027-01-02 to end these trials and accept this as a limit of the panel:** the screen of a room panel goes dark between uses, and a
page on a dark screen stops, so it doesn't draw for hours on end. The 24 hours count where the cards stay on the screen all day, on the tablet with the Home Map.

### WCAG 2.2 AA

Gone through on 2027-01-01 for the Home Map, the settings and the small cards. Home Assistant has the page around them: its title, its
navigation and signing in (2.4.1, 2.4.2, 2.4.5, 3.1.1, 3.2.3, 3.2.6, 3.3.8). There is no audio or video with content of its own (1.2, 1.4.2), and nothing
goes by how a device is moved (2.5.4).

| Criteria | How they are met |
|---|---|
| 1.1.1, 1.3.1, 4.1.2 Names, structure, roles | `test/accessibility.mts` and `test/spoken.mts`. Charts are sliders that say their values |
| 1.3.2, 2.4.3 Order | Tab order looked through on every screen, and back to what opened a window in `behavior/access.mts` |
| 1.3.3, 1.4.1 More than shape, place or colour | States have a word or another symbol. What is picked has an edge (`behavior/readable.mts`) |
| 1.3.4, 1.4.4, 1.4.10 Turning, larger text, 400% zoom | `behavior/larger-text.mts`, and `wholeAt400` in `behavior/access.mts` |
| 1.3.5 Fields about the user | There are none |
| 1.4.3, 1.4.11 Contrast | Words in `behavior/readable.mts`. Symbols and edges of fields were measured once. Symbols dimmed for a film can't be used then |
| 1.4.5 Pictures of text | None, except what a film's poster or an album's cover has on it |
| 1.4.12 Wider letters and lines | **Partly.** Nothing overlaps. Long song titles and the headline are cut sooner. The headline opens in full, and a song's title is in its details. Two lines for a title would change how the player looks: left as it is |
| 1.4.13 What shows on hover | Only the browser's own tips, and the reading of a chart, which the keyboard gives too |
| 2.1.1, 2.1.2, 2.1.4 Keyboard | Every control was reached and left again. No shortcut is a single letter |
| 2.2.1 Time | A second press may take 20 seconds with a keyboard or a screen reader, and 3 with a finger. After that it starts again, and nothing is lost |
| 2.2.2, 2.3.1 Movement | Everybody can switch what moves off on their screen, with **Less motion** behind the heart of the Home Map, or ask their device for it. Nothing flashes three times a second |
| 2.4.6, 2.4.7, 2.4.11 Headings, focus | Focus is seen on every control, and nothing covers it |
| 2.5.1, 2.5.2, 2.5.7 Gestures, letting go, dragging | Levels take a tap, lists two taps or arrow keys, the plan has buttons to move things. A press counts when it is let go |
| 2.5.3 Name as it stands there | `test/spoken.mts` |
| 2.5.8 Size | 24 pixels, or that much room around it |
| 3.1.2 Language | Each card says its own, which may be another one than Home Assistant's |
| 3.2.1, 3.2.2, 3.2.4, 3.3.7 No surprises | Nothing happens on focus. Settings wait for Save, and keep what was entered |
| 3.3.1 to 3.3.4 Mistakes | Each stands beside its field in words. Changes are reviewed before saving, and can be undone |
| 4.1.3 Messages | Toasts, results and alerts are announced |

### What lives as long as the page

Reviewed on 2027-01-01. Everything else belongs to a card and goes with it.

| What | Whose it is |
|---|---|
| `homeStore` in `home/store.ts`, and the queue of saves in `home/settings-io.ts` | The viewer, the privilege and the connection of now |
| `selfUpdate` and `troubleNotice` in `ui/` | The page. One subscription, for the connection of now |
| Forecasts, climate history and recent music (`sharedBy`) | A connection or a module, with the viewer in the key. Gone with the last card that wants it |
| The film shelf, `posters` and `starter` in `features/films/` | The viewer and the connection of now |
| What was picked last on a player (`features/music/turns.ts`) | A player. It counts for the viewer and the home of then only |
| `lessMotion` in `ui/still.ts` | This browser. The cards on the page listen to it |
| The position just sought in a song (`devices/player/player.ts`) | A player, for three seconds |
| Date formats, languages and what the plan draws once for a floor | Nobody: the same for everybody |

### Change exercises

Done on 2027-01-01 on `501faba6` in a separate copy that was thrown away. Each had a test of its own, and nothing unrelated failed.

| Request | Implementation files that changed |
|---|---|
| A dryer of an invented brand with its own status words | Its module, and two lines in the list in `devices/appliance/index.ts`. `npm run reference` adds it to the settings guide |
| The floor plan, opened from Rooms, leads back to Rooms | `features/setup/page/navigation.ts` |
| Holding the light on a room panel opens the page of its lamps | `cards/room-panel/index.ts`, with the shared `ui/hold.ts` as it is |

None of them shows that a file has to be split further.

### What comes next

The order, agreed on 2027-01-01. What is measured on a device comes early, because it can change what is worth building.

1. Review the work since `f347c4c9` and pin the actions. Done: four faults found and mended.
2. Measure `v3.6.1` and the candidate on a room panel and a Windows desktop. Do the three change exercises. The exercises are done, and the panel is measured.
   [Its 24 hours](#24-hours-on-a-wall-panel) were given up.
3. Give climate history, film shelves, recent music and forecasts one shared way to share a request. Check that a dial and a volume slider let go when their card
   leaves the page. Done: they did already, in all three browsers.
4. Fill [the gaps in the tests](#step-4-test-evidence). Done.
5. Check accessibility by hand. Done.
6. Find what outlives its owner, and what nonsense from outside does. Done: a subscription that stayed with every new connection, failed automations
   shown to the next account, a room dimmed after the map was gone, and a chart that froze the page over a broken sensor. All are mended.
7. The independent review.

Rules for this work:

- Accessibility covers the Home Map, the settings and the cards that people open on their own devices. The room panel is made for a fixed
  screen on a wall that nobody sets up for themselves, so zoom, larger text, the keyboard and screen readers aren't part of its review.
- A part is open or has evidence that can be looked up. There are no percentages, and no grade before the review.
- Who wrote a change doesn't review it for the final assessment.
- Split a file further only where a change exercise or a fault shows that it is needed.
- The ten full runs in a row are those of ordinary pushes to `main`. A failed one starts the count again.
- Randomized tests are for merging and normalizing settings. Mutation testing runs once on those and on saving, not with every change.

## Acceptance criteria

| Category | Required evidence |
|---|---|
| Architecture | Zero dependency violations, eager runtime cycles or structural exceptions. Each shared mutable resource has ownership, invalidation and disposal documented. |
| Separation of concerns | Settings, Home Map and Room panel responsibilities have independently testable transitions and clear coordinating entry points. |
| Reusability | Contract tests verify fourteen card identifiers, version 2 settings, dashboard options, private modules, HA helpers and service behavior across all three fictional homes. |
| Type safety | Strict types and runtime validation cover Home Assistant data, settings, module output, storage, DOM actions and media metadata. |
| Readability | Independent review finds coherent control flow and consistent terminology across settings, UI, code and documentation. |
| Maintainability | Disposable change exercises localize a device interpretation, editor navigation rule and panel interaction. Review every snapshot change and require pure moves to preserve snapshots. |
| State management | Page, viewer, connection, configuration, card, view and operation lifetimes have explicit boundaries. Shared consumers survive a peer disconnect. No obsolete work publishes or issues follow-up commands. |
| Error recovery | Deterministic tests cover settings conflicts, lock failures, interrupted write responses, reconnects, invalid settings, privilege changes and module failures. Uncertain commands are never repeated automatically. Recovery preserves unrelated controls and authorized last-known-good settings. |
| Testing | Critical settings, lifecycle, command routing and conflict logic reach 90% branch coverage with high-risk cases and targeted mutation tests. Three browser engines and ten consecutive full verification runs pass. Authenticated fictional Home Assistant trials pass on the supported minimum and pinned current versions. |
| Accessibility | Applicable WCAG 2.2 AA checks pass. Verify TalkBack, Android touch, NVDA, Windows keyboard and 400% reflow. Record names, values, focus restoration, error announcements, reflow and single activation. No material accessibility blockers remain. |
| Performance | All budgets below pass, climate sampling semantics are preserved and memory and responsiveness stabilize in synthetic soaks, and in a 24-hour physical one on a device that shows the cards all day. |
| Documentation | Verify internal links, generated reference, examples and compatibility statements. Document ownership, session changes, save guarantees and recovery, module trust, migration and reproduction. |
| CI/CD | Every-change checks and scheduled extended verification pass. Two clean builds under the pinned toolchain produce identical distributables with recorded checksums. Release checks verify the exact tested revision. |

The independent review records a grade for every category, before-and-after measurements, decisions and tradeoffs,
verification results, and remaining limits against the exact revision. Breaking changes require documented
limitations, measured justification, an architectural decision, repeatable migration and dry run, backup and
rollback, at least one stable minor release of compatibility and tested upgrades from supported configurations.

### Lifecycle boundaries to verify

| Owner | Resources and retirement condition |
|---|---|
| Page | Shared home store and language coordination, through page unload |
| Viewer | Viewer-specific settings and caches, through account or privilege change |
| Connection | Subscriptions, reads and retries, through connection replacement |
| Home configuration | Resolved devices, modules and derived settings, through relevant configuration changes |
| Card | Rendering, interaction and local resources, through disconnect |
| View | Visible feature data and subscriptions, through view close |
| Operation | Pending save, request or playback action, through completion, cancellation or supersession |

Check exactly-once disposal and evidence that a stale owner cannot publish. Closing a view releases its
subscriptions. Playback explicitly requested by the viewer may continue after closing its menu until it
finishes or the viewer, target or selected film changes.

## Performance acceptance

Use a low-powered Android wall tablet and Windows desktop with identical builds and fictional configurations.
A budget counts on the device that shows that card: a small room panel isn't judged by the Home Map. The Home Map aims at a mid-range
tablet, the Samsung Galaxy Tab A11+. This round has no measurements on one, so its budgets in time and the 24-hour soak stay open and the review says so.
Record the model, memory, OS, browser or WebView, screen resolution, refresh rate and power settings. Use
the deterministic fixture, 40 ms round-trip latency, and 150 ms round-trip latency at 5 Mbps. Collect at least
30 cold starts and 100 representative interactions per candidate. Report median and p95, timing local feedback
independently of command acknowledgement.

| Measurement | Budget | On a small wall panel |
|---|---|---|
| First usable Home Map on Android | p95 ≤ 2.5 s | It has no Home Map |
| Tap to visible local feedback | p95 ≤ 100 ms | p95 ≤ 150 ms |
| Open loaded panel | p95 ≤ 200 ms | p95 ≤ 500 ms |
| Slider to visible feedback | p95 ≤ 50 ms | p95 ≤ 150 ms |
| Cold monthly history at 40 ms RTT | p95 ≤ 4 s | It has no climate history |
| Warm monthly history within cache lifetime | 0 additional requests | The same |
| Requests dispatched after cancellation | 0 | The same |
| Gzip production artifact | ≤ 500,000 bytes | The same |
| Retained heap growth after synthetic soak | < 8 MiB | The same |
| Unexplained persistent listeners after cleanup | 0 | The same |
| Unhandled browser errors | 0 | The same |

**Small wall panels have budgets of their own** since 2027-01-01, by the owner's decision: screens with a chip like the PX30, whose four slow cores take
about 25 times as long as a desktop computer. They are lower than the ones this plan began with, and near what was measured, so meeting them says that
nothing got worse, not that the panel is fast. The reasons: a button answers at once with a flash, 52 ms in the median. What is left is mostly the browser's
own layout and painting, which trials with simpler shadows, gradients and layers didn't shorten. Pages that stay laid out while nobody sees them would
save about a tenth more, for a second copy of every page. Any other device has the budgets on the left.

Compare bounded point samples, shared requests, bounded historical windows and progressive rendering using request
count, transferred bytes, completion time, concurrency, main-thread work, server load and accuracy. Aim for at
least 60% fewer cold monthly requests when an equivalent strategy meets the latency and payload budgets.
Verify missing values, attribute changes, unit conversions, retention limits and daylight-saving transitions.
Profile the tablet before rendering changes. The soak needs a device whose screen stays on all day: a page on a dark
screen stops, and [a small room panel](#24-hours-on-a-wall-panel) isn't one. Exercise media, climate, panels, floor changes, browser
backgrounding, connection interruptions and configuration refreshes in the physical soak. Record retained
heap, nodes, canvas allocation, listeners, responsiveness and errors. Investigate any missed budget and record
the justification and acceptance decision if a target needs to change.
