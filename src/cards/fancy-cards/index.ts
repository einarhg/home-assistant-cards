// fancy-cards.js: six small cards and two full-width dashboard views.
//
//   hero.ts      fancy-hero-card      sky, weather, greeting and house chips
//   washer.ts    fancy-washer-card    animated washing machine with controls
//   climate.ts   fancy-climate-card   round thermostat dials
//   rooms.ts     fancy-rooms-card     room tiles with glowing bulbs
//   vacuum.ts    fancy-vacuum-card    robot vacuum: start, or stop and go home
//   music.ts     fancy-music-card     now playing, with the music library
//   base.ts      their base class and shared look
//

import { defineCard } from '../../ui/base-card.ts';
import { hero } from './hero.ts';
import { washer } from './washer.ts';
import { climate } from './climate.ts';
import { rooms } from './rooms.ts';
import { vacuum } from './vacuum.ts';
import { music } from './music.ts';
import { heating } from '../../features/climate/heating-card.ts';
import { movie } from '../../features/films/movie-card.ts';

[hero, washer, climate, rooms, vacuum, music, heating, movie].forEach(([tag, cardClass, info]) => defineCard(tag, cardClass, info));
