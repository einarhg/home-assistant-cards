// What a camera looks at, drawn on the plan: it fades with the distance, and lights up with the camera's badge (badges.ts).
import { viewCone } from '../../features/floorplan/view-cone.ts';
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
    const seen = `M${viewCone(model.floor, { at, direction, angle, radius }).map((corner) => corner.map((n) => +n.toFixed(1)).join(' ')).join('L')}Z`;
    return [svg`<radialGradient id="look-${id}" gradientUnits="userSpaceOnUse" cx=${x} cy=${y} r=${radius}>
        <stop stop-color=${SKY} stop-opacity=".6"></stop><stop offset=".55" stop-color=${SKY} stop-opacity=".3"></stop>
        <stop offset="1" stop-color=${SKY} stop-opacity="0"></stop></radialGradient>
      <path class="camera-cone" id="cone-${id}" data-on=${tabOf(camera) ?? nothing} d=${seen} fill="url(#look-${id})"></path>`];
  });
  return cones.length ? svg`${cones}` : '';
}
