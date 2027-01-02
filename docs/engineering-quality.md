# Engineering quality standard

Record the revision, environment, results and remaining limits. Separate synthetic, authenticated frontend
and physical device evidence. Keep the assessment provisional until an independent reviewer verifies all
criteria. An A+ requires every check to pass.

## Verification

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

Count ten consecutive full runs on ordinary pushes to `main`. A failure restarts the count.
For [randomized settings tests](../test/unit/settings-properties.test.mts), record the failing seed and case.
For targeted mutation tests, change one condition at a time in isolation. Verify that the test fails and
passes again after restoring the source. Run these trials separately from CI.

In a worktree under `test/out/`, pass `--test-coverage-exclude=node_modules/**` and
`--test-coverage-include=src/**/*.ts` to Node and verify that the report names every target file.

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

Compare identical builds and fictional homes on Windows and Android. Use a Galaxy Tab A11+ for Home Map
and a PX30-class device for the small room panel. The panel budgets track regressions on slower hardware.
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

Compare bounded point samples, shared requests, bounded historical windows and progressive rendering using request
count, transferred bytes, completion time, concurrency, main-thread work, server load and accuracy. Aim for at
least 60% fewer cold monthly requests when an equivalent strategy meets the latency and payload budgets.
Verify missing values, attribute changes, unit conversions, retention limits and daylight-saving transitions.
Profile the tablet before rendering changes. Run the 24-hour soak on an always-on Home Map tablet.
Exercise media, climate, panels, floor changes, browser
backgrounding, connection interruptions and configuration refreshes in the physical soak. Record retained
heap, nodes, canvas allocation, listeners, responsiveness and errors. Investigate any missed budget and record
the justification and acceptance decision if a target needs to change.

## Reference measurements

The January 2027 assessment lacks an independent review, ten consecutive passing runs, Home Map tablet
timings and soak, and a physical retest after room panel optimizations. Results below apply to the versions tested.

### Windows fixture baseline

On revision `ed9c9b9d`, Windows build 26300 with an AMD Ryzen 9 5950X, 34.3 GB RAM, Node 24.11.1
and Playwright Chromium 153.0.8010.12 passed `npm test` and the synthetic performance check.
The production artifact was 1,347,820 bytes raw and 480,682 bytes gzipped. The snowy map's single
mount took 609 ms to its first fixture frame. Over 720 synchronous state updates the median was 37 ms,
p95 was 69 ms and retained heap grew by about 1.1 MiB from warm-up. The listener count stayed at 88.
The simulated cold month transferred 615,501 reply bytes with peak concurrency 13, and leaving that
view dispatched zero further requests. The fixture timing measures neither Android startup nor physical input latency.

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

The panel registered all 27 stationary touches. With frosted glass the frame interval rose from 17 to 151 ms.
Desktop results after changes to page reuse and slider handling cannot establish panel performance.

### Interrupted wall panel runs

On January 1–2, 2027 the PX30 browser closed during both attempts. The screen stayed on, states changed
every two seconds and a page opened or closed each minute. Neither run completed the 24-hour test.

| | First run | Second run |
|---|---|---|
| Cards, background | `f83dee11`, classic | `d5bb7970`, weather |
| Ended after | 266 minutes | 103 minutes |
| Slowest of 120 frames, most of the time | 0.27 to 0.33 s | 0.25 to 0.35 s |
| The same before the end | up to 0.52 s in the last hour and a half | 0.57 s in the last report |
| Nodes, and the heap as the browser rounds it | unchanged | unchanged |
| Errors on the page | none | none |

The cause is unknown. Device logs were not reviewed. Stable desktop replay cannot rule out a device-specific
leak. The owner ended these trials and accepts this limit of the panel: its screen goes dark between uses, and a page on a
dark screen stops. Collect browser and device logs during the always-on tablet test.

### Accessibility coverage

**Room panels aren't part of accessibility reviews,** by the owner's decision. They are made for a fixed screen on a wall
that nobody sets up for themselves. Reviews cover the Home Map, Settings and the cards that people open on their own devices.

The January 2027 review covered Home Map, Settings and the small cards. It excluded the fixed room panel
from keyboard, screen reader, zoom and large-text checks. Short TalkBack and NVDA trials found no issues.
**WCAG 1.4.12 remains partial.** Wider spacing truncates song titles and headlines earlier. Verify access
to the complete text in the song details and expanded headline. The owner leaves it so: a second line for titles would
change how the player looks.

Home Assistant has the page around the cards: its title, its navigation and signing in. There is no audio or video with
content of its own, and nothing goes by how a device is moved.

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

## Shared resources

| What | Owner |
|---|---|
| `homeStore` in `home/store.ts`, and the queue of saves in `home/settings-io.ts` | Current viewer, privileges and connection |
| `selfUpdate` and `troubleNotice` in `ui/` | One page subscription per active connection |
| Forecasts, climate history and recent music (`sharedBy`) | A connection or a module, with the viewer in the key. Gone with the last card that wants it |
| The film shelf, `posters` and `starter` in `features/films/` | Current viewer and connection |
| What was picked last on a player (`features/music/turns.ts`) | Player, viewer and home |
| `lessMotion` in `ui/still.ts` | This browser. The cards on the page listen to it |
| The position just sought in a song (`devices/player/player.ts`) | A player, for three seconds |
| Date formats, languages and what the plan draws once for a floor | Shared across viewers |

### Change exercises

On `501faba6`, each change was tested in isolation. Repeat the exercises to check coupling.

| Request | Implementation files that changed |
|---|---|
| A dryer of an invented brand with its own status words | Its module, and two lines in the list in `devices/appliance/index.ts`. `npm run reference` adds it to the settings guide |
| The floor plan, opened from Rooms, leads back to Rooms | `features/setup/page/navigation.ts` |
| Holding the light on a room panel opens the page of its lamps | `cards/room-panel/index.ts`, with the shared `ui/hold.ts` as it is |
