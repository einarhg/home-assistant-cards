# Changelog

## v3.3.0

### Photo frame for idle screens

- Room panels can display photos from a Home Assistant media-browser folder, including an Immich library exposed through that browser, alongside the time and weather.
- Configure the media folder and idle delay in **Settings → General**. Room panels participate unless excluded with `hide: [photos]`; Home Map requires enabling **Photos on this screen** separately on each screen through the heart menu.
- The first tap dismisses the frame without activating a control underneath. Guest mode, warnings and active music or film experiences keep photos hidden.
- Improved clock contrast on bright photographs.

### Films and movie night

- Start or resume a film or episode directly from its poster, with pending feedback while playback starts.
- Repeated taps on the same pending poster are ignored; selecting another poster supersedes the pending selection.
- Movie-night lighting can follow playback initiated from the film menu. A shared `films.start_lights` setting and menu switch control this behavior; lighting changes are requested only after Home Assistant accepts playback.

### Layout and reliability

- Wind and humidity readings fit on tablet layouts in German and French.
- Media-browser response handling is shared in core rather than duplicated in individual views.
- Browser checks use more consistent waiting periods, including settings feedback, to reduce timing-related failures on slower machines.

### Documentation

- Reworked the README into a visual guide, beginning with the actual Home Map and showing customization, background styles, collections, room controls, media and the photo frame.
- Updated the card, setup, configuration, device, tab and architecture guides and settings reference to reflect the new capabilities.

### Updating

No mandatory configuration migration was identified in the changes since v3.2.0. Install the new card version before saving settings that use its new options. Photo-frame setup is optional; Home Map participation is per screen. Before rolling back, remove settings unsupported by the older version.

See [card documentation](docs/cards.md), [configuration](config/README.md) and the [full comparison](https://github.com/einarhg/home-assistant-cards/compare/v3.2.0...v3.3.0).
