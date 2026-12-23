// fancy-cards.js: six small cards, and Heating by room and the films menu on dashboards of their own.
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
import '../../features/climate/heating-card.ts';
import '../../features/films/movie-card.ts';

[hero, washer, climate, rooms, vacuum, music].forEach(([tag, cardClass, info]) => defineCard(tag, cardClass, info));
