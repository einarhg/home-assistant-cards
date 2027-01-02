# Decisions

Homeowners can customize the dashboard with an [LLM](setup.md#set-up-the-whole-home) or
[by hand](cards.md#home-settings). Neither path requires a fork or a release. The LLM comes first in the guides and on the
settings page, because rooms, devices, a floor plan and helpers are much work by hand. By hand has to work well too.

The licence is AGPL-3.0: anybody may use the cards, companies too, but whoever passes them on shares the source.

## Configuration and extensions

- Store settings in the hidden Home Assistant dashboard. It provides authenticated access, supports
  edits through the API and remains available for repairs when the map fails to render.
- Keep shared choices in one document. Reserve card options for differences between screens.
  Generate forms, validation and the reference from the [settings rules](architecture.md#a-setting).
  The JSON editor exposes the complete document. Every editor works on the same draft.
- Give devices stable IDs so rooms can have any number of each kind. Start integration-specific work
  in a [private module](devices.md#private-or-a-pull-request). Store its source in settings for backup
  and deployment. Never load it from files in Home Assistant's `www` folder: those can be read without logging in.
  A private repository can supply shared source for larger installations.
- Modules return structured data. The cards own rendering so new devices inherit the same controls,
  accessibility and translations. Add a [device kind](devices.md#a-new-kind-of-device) when devices
  share a contract the existing kinds cannot express.
- Use [blueprints](../home-assistant/README.md) for work that must continue with no dashboard open.
  Settings can report differences between a blueprint instance and the home. Preserve manual automation edits.
- Ship one resource so every card uses the same version. Preserve old card names and settings on upgrade.
  Follow the [compatibility requirements](engineering-quality.md#acceptance-criteria) for breaking changes.

## Interaction

- The Home Map is the one screen for the whole home. The pages Overview and Robot vacuum went in 2.0.0: they showed what
  the map shows, and each had to be kept up beside it. A home without a floor plan has the
  [small cards](cards.md#pages-and-small-cards).
- Keep Home health and Settings inside Home Map so kiosk users can return without the Home Assistant bar.
  Share one browser history entry across map overlays to avoid empty Back steps.
- Use [shared controls](architecture.md#how-it-looks). Reserve the brightest fill for the primary action.
  Mark selections with an edge and tint. Keep tab labels visible and move overflow into More.
- Use the viewer’s language and apply household wording last. [Translation files](../languages/README.md)
  pair English keys with translations so contributors can edit them without changing components.
- Define room power once across cards. Only the household decides which lights stay independent.
  Require confirmation before cleaning the whole home and wait for the robot to report progress.
  A successful service call confirms dispatch only. Allow 45 seconds for slow polling.
- Keep robot controls in Chores. Home on the map has no button for a robot.
- A poster starts playback in one tap. Keep [idle photos](cards.md#photos-when-nobody-uses-the-screen)
  optional per map browser because phones and wall tablets can share a dashboard.

## Layout and rendering

- Describe the [floor plan](floor-plan.md) with coordinates and dimensions. A model can place objects from
  a measured drawing and a homeowner can adjust them on the grid. Scale furniture to its footprint.
  Keep room labels inside their walls and reserve colour for lighting, climate and interactive controls.
- On a small screen split a room's name or make it smaller before it goes over a wall. An icon never stands in for it:
  whoever has the text larger needs to read it.
- Let wind decide how rain and snow fall on the map, but never up the screen: people take that for a mistake.
- Use lit-html templates to escape values and preserve focus and input across updates. The shared card
  base owns the Home Assistant lifecycle.
- Keep glows slow, and their steps as fine as they are. With half as many steps they looked as if they stuttered.
- Share animation timing and respect reduced motion per screen. Let slower screens disable
  [glass blur](cards.md#slow-screens) independently of the household background.

## Household data

- Enable [Security and Energy](tabs.md) per home. Let the household define coverage, meter direction
  and exclusions. Only sum complete, non-overlapping readings. Report observed states and distinguish
  an unavailable detector from an active alarm. Never say that a home is secure: the cards know only the devices listed.
- Keep hot tub phase detection in the automation so it runs continuously. Use average power and outside
  temperature together because heat loss varies with weather. Calendar entries preserve history and allow
  corrections.

## Current limits

The dashboard represents one home. Right-to-left layouts are unsupported. The floor plan editor uses
geometry and does not display an image underlay. An LLM measures in a picture better.

Left out on purpose:

- Device kinds that nobody has asked for. When several homes write the same module for
  [any other device](devices.md#any-other-device), it should become a kind.
- A colour for a piece of furniture. Only a curtain or a blind can have one.
- An integration in Python in place of the helpers and blueprints. Think again if the Home Assistant side outgrows them.
