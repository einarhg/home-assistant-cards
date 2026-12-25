// A TV on the plan whose settings say which way it faces: its screen, and the light it throws on the floor while it is on.
// Any other TV is part of the home's own drawing, if it is drawn at all.

import type { Device } from '../../home/home.ts';

type Tv = Device<'tv'>;
type DrawnTv = Tv & { at: NonNullable<Tv['at']>; turn: number };

/** How wide a screen usually is, in metres. */
const USUAL_WIDTH = 1.3;

export const isDrawn = (tv: Tv): tv is DrawnTv => !!tv.at && tv.turn !== undefined;

const placeOf = ({ at, turn }: DrawnTv) => `translate(${at[0]} ${at[1]}) rotate(${turn})`;
const widthOf = ({ width }: DrawnTv, unitsPerMetre: number) => width ?? USUAL_WIDTH * unitsPerMetre;

/** For every `tvLight`, once in a drawing. The light is strongest at the screen, and there is none behind it. */
export const TV_LIGHT = `<defs><clipPath id="tvfront"><rect x="-70" y="3" width="140" height="200"/></clipPath>
  <radialGradient id="tvlight" fx=".5" fy=".05"><stop offset="0" stop-color="#d8ecff" stop-opacity=".65"/>
  <stop offset=".4" stop-color="#8cc4ff" stop-opacity=".32"/><stop offset="1" stop-color="#8cc4ff" stop-opacity="0"/></radialGradient></defs>`;

/** Its light on the floor, drawn for a screen 100 wide that faces down. A larger screen shines further. */
export const tvLight = (tv: DrawnTv, unitsPerMetre: number) =>
  `<g id="tvl-${tv.id}" class="tvl" transform="${placeOf(tv)} scale(${(widthOf(tv, unitsPerMetre) / 100).toFixed(3)})">`
  + '<ellipse cx="0" cy="88" rx="66" ry="110.5" fill="url(#tvlight)" clip-path="url(#tvfront)"/></g>';

/** Its screen, from above. */
export const tvScreen = (tv: DrawnTv, unitsPerMetre: number) => {
  const half = Number((widthOf(tv, unitsPerMetre) / 2).toFixed(1));
  return `<path id="tv-${tv.id}" class="tv" transform="${placeOf(tv)}" d="M${-half} 0H${half}"/>`;
};
