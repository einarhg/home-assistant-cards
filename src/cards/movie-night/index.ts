// movie-night-card: the menu for films. The Home Map and the room panel show it too.

import { Movie } from '../../features/films/movie-card.ts';
import { defineCard } from '../../ui/base-card.ts';

declare global {
  interface HTMLElementTagNameMap {
    'movie-night-card': Movie;
  }
}

defineCard('movie-night-card', Movie, { name: 'Movie night', description: 'Light levels for films, and the player' });
