// What a camera looks at, drawn on the plan: a sector that fades with the distance, and lights up with the camera's badge (badges.ts).
import { tabOf } from '../../home/home.ts';
import { nothing, svg } from '../../ui/html.ts';
import { SKY } from '../../ui/styles.ts';
import type { PlanModel } from './model.ts';

/** How wide and how far a camera looks that doesn't say: degrees and metres. */
const ANGLE = 90, RANGE = 4;

/** The cones of the cameras that say which way they look, in the plan's own units: they turn with the drawing. */
export function cameraCones(model: PlanModel) {
  const cones = model.placed('camera').flatMap((camera) => {
    const { id, direction, angle = ANGLE, range = RANGE } = camera, at = (model.portrait && camera.atPortrait) || camera.at;
    if (!at || direction === undefined) return [];
    const [x, y] = at, radius = range * model.floor.unitsPerMetre;
    const edge = (degrees: number) => {
      const turn = degrees * Math.PI / 180;
      return `${+(x + radius * Math.sin(turn)).toFixed(1)} ${+(y - radius * Math.cos(turn)).toFixed(1)}`;
    };
    const sector = `M${x} ${y}L${edge(direction - angle / 2)}A${radius} ${radius} 0 ${angle > 180 ? 1 : 0} 1 ${edge(direction + angle / 2)}Z`;
    return [svg`<radialGradient id="look-${id}" gradientUnits="userSpaceOnUse" cx=${x} cy=${y} r=${radius}>
        <stop stop-color=${SKY} stop-opacity=".6"></stop><stop offset=".55" stop-color=${SKY} stop-opacity=".3"></stop>
        <stop offset="1" stop-color=${SKY} stop-opacity="0"></stop></radialGradient>
      <path class="camera-cone" id="cone-${id}" data-on=${tabOf(camera) ?? nothing} d=${sector} fill="url(#look-${id})"></path>`];
  });
  return cones.length ? svg`${cones}` : '';
}
