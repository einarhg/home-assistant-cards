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
import { hero } from './hero.js';
import { washer } from './washer.js';
import { climate } from './climate.js';
import { rooms } from './rooms.js';
import { vacuum } from './vacuum.js';
import { music } from './music.js';

[hero, washer, climate, rooms, vacuum, music].forEach(([tag, cardClass, info]) => defineCard(tag, cardClass, info));
