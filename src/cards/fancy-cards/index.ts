// fancy-cards.js: six small dashboard cards with animated pictures, one file each.
//
//   hero.js      fancy-hero-card      sky, weather, greeting and house chips
//   washer.js    fancy-washer-card    animated washing machine with controls
//   climate.js   fancy-climate-card   round thermostat dials
//   rooms.js     fancy-rooms-card     room tiles with glowing bulbs
//   vacuum.js    fancy-vacuum-card    robot vacuum: start, or stop and go home
//   music.js     fancy-music-card     now playing, with the music library
//   base.js      their base class and shared look
//
// None of them is on a dashboard right now (Dec 2026); they stay available in the card picker.

import { defineCard } from '../../shared/base-card.ts';
import { hero } from './hero.ts';
import { washer } from './washer.ts';
import { climate } from './climate.ts';
import { rooms } from './rooms.ts';
import { vacuum } from './vacuum.ts';
import { music } from './music.ts';

[hero, washer, climate, rooms, vacuum, music].forEach(([tag, cardClass, info]) => defineCard(tag, cardClass, info));
