// The floor plan drawing, in plan units (config.js has the rooms): defs, furniture, walls, windows and
// doors, and the geometry for light: where light from a room spills into the next one, and which
// openings sunlight or moonlight falls through.

import { OPEN_PLAN } from './config.js';
import { inPolygon, points } from './geometry.js';

// Drawing helpers for furniture lines (class "f").
const rect = (x1, y1, x2, y2, rx, cls) => `<rect class="${cls || 'f'}" x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" rx="${rx || 0}"/>`;
const circle = (cx, cy, r, cls) => `<circle class="${cls || 'f'}" cx="${cx}" cy="${cy}" r="${r}"/>`;
const line = (x1, y1, x2, y2, cls) => `<path class="${cls || 'f'}" d="M${x1} ${y1}L${x2} ${y2}"/>`;
/** A chair w×h at x, y, turned by deg, with its back. */
const chair = (x, y, deg, w, h) =>
  `<g transform="translate(${x} ${y}) rotate(${deg})"><rect class="f" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${Math.min(w, h) / 3}"/><path class="f" d="M${-w / 2 + 3} ${-h / 2 - 4}H${w / 2 - 3}"/></g>`;

/** Masks and filters: the rug mask (furniture cut out of the rugs), hot tub water, glow and shadow filters. */
export const DEFS =
  '<mask id="rugm" maskUnits="userSpaceOnUse" x="0" y="0" width="1400" height="1100"><rect width="1400" height="1100" fill="#fff"/><g fill="#000" stroke="#000" stroke-width="4"><path d="M410 505H505V665H585V748H410Z"/><rect x="425" y="490" width="83" height="15" rx="6"/><rect x="425" y="748" width="83" height="16" rx="6"/><rect x="550" y="528" width="68" height="108" rx="6"/><rect transform="translate(518 438) rotate(-48)" x="-34" y="-30" width="68" height="60" rx="10"/><rect x="1018" y="397" width="200" height="170" rx="8"/><rect transform="translate(761 793) rotate(-60)" x="-26" y="-28" width="52" height="52" rx="15"/><rect transform="translate(855 793) rotate(60)" x="-26" y="-28" width="52" height="52" rx="15"/><circle cx="808" cy="773" r="17"/></g></mask><radialGradient id="water" cx="50%" cy="45%" r="65%"><stop offset="0" stop-color="#7fe8ff"/><stop offset=".6" stop-color="#2aa7d8"/><stop offset="1" stop-color="#155f9c"/></radialGradient><filter id="bloom" filterUnits="userSpaceOnUse" x="0" y="0" width="1400" height="1100"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter><filter id="wallsh" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity=".5"/></filter>';

/** Gradient of a light's glow on the floor; the card colours its stops. */
export const glowGradient = (key) =>
  `<radialGradient id="g${key}"><stop offset="0" stop-color="#ffc878" stop-opacity=".85"/><stop offset=".38" stop-color="#ffc878" stop-opacity=".38"/><stop offset="1" stop-color="#ffc878" stop-opacity="0"/></radialGradient>`;

/** Warm glow of a heating radiator. */
export const RADIATOR_GLOW =
  '<defs><radialGradient id="rgl"><stop offset="0" stop-color="#e48f57" stop-opacity=".6"/><stop offset=".6" stop-color="#e48f57" stop-opacity=".4"/><stop offset="1" stop-color="#e48f57" stop-opacity="0"/></radialGradient></defs>';

/** The TV's light on the living room floor. */
export const TV_LIGHT =
  '<g class="glow" clip-path="url(#cl-open)"><defs><clipPath id="cl-tvl"><rect x="300" y="300" width="386" height="600"/></clipPath><radialGradient id="gtv" fx=".95" fy=".5"><stop offset="0" stop-color="#d8ecff" stop-opacity=".65"/><stop offset=".4" stop-color="#8cc4ff" stop-opacity=".32"/><stop offset="1" stop-color="#8cc4ff" stop-opacity="0"/></radialGradient></defs><g id="tvl" class="tvl"><ellipse cx="525" cy="595" rx="210" ry="125" fill="url(#gtv)" clip-path="url(#cl-tvl)"/></g></g>';

// The office chair, drawn from above: five legs on wheels, seat and arms.
const OFFICE_CHAIR =
  '<path class="f thin" d="M842 588L867.7 596.3"/><circle class="f thin" cx="867.7" cy="596.3" r="3.2"/><path class="f thin" d="M842 588L842.0 615.0"/><circle class="f thin" cx="842.0" cy="615.0" r="3.2"/><path class="f thin" d="M842 588L816.3 596.3"/><circle class="f thin" cx="816.3" cy="596.3" r="3.2"/><path class="f thin" d="M842 588L826.1 566.2"/><circle class="f thin" cx="826.1" cy="566.2" r="3.2"/><path class="f thin" d="M842 588L857.9 566.2"/><circle class="f thin" cx="857.9" cy="566.2" r="3.2"/><rect class="f seat" x="826" y="572" width="34" height="32" rx="10"/><rect class="f seat" x="830" y="565" width="24" height="6" rx="3"/><rect class="f seat" x="830" y="605" width="24" height="6" rx="3"/><path class="f seat" d="M822 569Q812 588 822 607L827 605Q819 588 827 571Z"/>';

/** All the furniture, drawn once. */
export const FURNITURE = [
  // Kitchen: counter with drawers, sink, hob, round table with five chairs, island with two stools
  rect(70.5, 265.5, 122.5, 751.5, 4),
  ...[310, 385, 445, 500, 575, 645].map((y) => line(70.5, y, 122.5, y, 'f thin')),
  rect(78.5, 510, 116.5, 566, 8) + circle(97.5, 538, 4, 'f thin'),
  rect(75.5, 652, 117.5, 713, 4),
  ...[[86.5, 668], [106.5, 668], [86.5, 698], [106.5, 698]].map((p) => circle(p[0], p[1], 7, 'f thin')),
  ...[-115, -45, 25, 100, 175].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return chair(325 + 74 * Math.sin(a), 372 - 74 * Math.cos(a), deg, 30, 24);
  }),
  circle(325, 372, 54, 'f solid'),
  rect(243, 532, 330, 657, 5, 'f solid') + circle(347, 563, 12) + circle(347, 621, 12),
  // Living room: rug, corner sofa, coffee table, armchair, plant, TV bench and TV
  '<rect class="f rug" mask="url(#rugm)" x="462" y="440" width="193" height="270" rx="14"/>',
  '<path class="f solid" d="M410 505H505V665H585V748H410Z"/>',
  line(440, 508, 440, 745, 'f thin') + line(440, 588, 505, 588, 'f thin') + line(440, 667, 505, 667, 'f thin'),
  rect(425, 490, 508, 505, 6) + rect(425, 748, 508, 764, 6),
  rect(550, 528, 618, 636, 6, 'f solid'),
  '<g transform="translate(518 438) rotate(-48)"><rect class="f solid" x="-34" y="-30" width="68" height="60" rx="10"/><path class="f thin" d="M-26 -18H26"/></g>',
  circle(676, 448, 17, 'f pot') + circle(676, 448, 12, 'soil'),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
    const deg = 40 * i + (i % 2 ? 14 : 0);
    const len = i % 2 ? 25 : 33;
    return `<g transform="translate(676 448) rotate(${deg})"><path class="lf" d="M0 -2Q9 -${len / 2} 0 -${len}Q-9 -${len / 2} 0 -2Z"/><path class="vn" d="M0 -4V-${len - 5}"/></g>`;
  }),
  rect(676, 488, 708, 760, 4) + '<path class="tv" d="M692 500V690"/>',
  // Entry wardrobe, hallway shelf
  rect(335.5, 80.5, 389.5, 191.5, 3) + line(362.5, 85, 362.5, 187, 'f thin'),
  rect(818, 270.5, 941.5, 295.5, 3),
  // Bathroom: shower, sink, toilet, cabinet
  '<path class="f solid" d="M553.5 80.5H630.5V115.5A37 37 0 0 1 593.5 152.5H553.5Z"/>' + circle(575.5, 105.5, 3, 'f thin'),
  rect(657, 80.5, 724, 120.5, 7) + '<ellipse class="f thin" cx="690" cy="100.5" rx="18" ry="10"/>',
  rect(750, 80.5, 787, 92.5, 4) + '<ellipse class="f solid" cx="768" cy="114.5" rx="16" ry="20"/>',
  rect(553.5, 172, 583.5, 246, 3),
  // Office: cupboard, corner desk, chair
  rect(873.5, 431.5, 941.5, 509.5, 3) + line(907.5, 435.5, 907.5, 505.5, 'f thin'),
  '<path class="f solid" d="M870 528H941.5V722H803V648H870Z"/>',
  OFFICE_CHAIR,
  // Bedroom: wardrobe, rug, bed with pillows, bedside tables, armchair
  rect(948.5, 270.5, 1239.5, 327.5, 3),
  ...[1028, 1100, 1160].map((x) => line(x, 274.5, x, 323.5, 'f thin')),
  '<rect class="f rug" mask="url(#rugm)" x="977" y="360" width="191" height="270" rx="14"/>',
  rect(1018, 397, 1218, 567, 8, 'f solid') + line(1142, 401, 1142, 563, 'f thin'),
  rect(1172, 412, 1210, 474, 9) + rect(1172, 490, 1210, 552, 9),
  rect(1183, 350, 1218, 392, 4) + rect(1183, 572, 1218, 614, 4),
  chair(990, 690, 212, 42, 38),
  // Laundry room and washer; balcony: planters, barbecue, seats around a small table, hot tub rim
  rect(110, 90, 318, 248, 14, 'f ghost') +
    rect(126, 170, 190, 234, 7, 'f solid') +
    circle(158, 202, 21, 'f thin') +
    rect(94, 776, 146, 802, 4, 'f thin') +
    line(100, 785, 140, 785, 'f thin') +
    line(100, 793, 140, 793, 'f thin') +
    rect(94, 878, 146, 904, 4, 'f thin') +
    line(100, 887, 140, 887, 'f thin') +
    line(100, 895, 140, 895, 'f thin') +
    rect(98, 805, 142, 875, 10, 'f solid') +
    rect(104, 812, 136, 868, 6, 'f bbq') +
    line(92, 820, 92, 860, 'f') +
    rect(143, 813, 158, 867, 4, 'f solid') +
    [822, 840, 858].map((y) => circle(150.5, y, 4.5, 'f knob') + line(150.5, y, 153.5, y - 3, 'f knob')).join(''),
  '<circle class="f rug" mask="url(#rugm)" cx="808" cy="808" r="60"/>' + chair(761, 793, -60, 52, 48) + chair(855, 793, 60, 52, 48) + circle(808, 773, 17, 'f solid'),
  circle(1140, 833, 76, 'f solid'),
].join('');

/** The hot tub's water and steam (lit by the card while it is on). */
export const HOT_TUB = '<circle class="tub" id="tub" cx="1140" cy="833" r="66"/><g class="steam" id="steam"><path d="M1110 830q8 -12 0 -24"/><path d="M1140 836q8 -12 0 -24"/><path d="M1170 830q8 -12 0 -24"/></g>';

/** Windows, one path. */
export const WINDOWS = 'M82 755H212 M330 838H715 M715 780V838 M750 735H945 M960 735H1220 M1245 620V665';
const OUTER = 'M65 260V899 M65 260H330V75H455 M540 75H820V265H1245V620 M1245 665V783'; // outer walls
const INNER = 'M550 75V268H725 M800 268H820 M715 428H795 M870 428H945 M945 265V340 M945 410V745 M715 428V780 M65 755H82 M212 755H225 M300 655V838 M300 838H330 M715 735H750 M945 735H960 M1220 735H1245'; // inner walls

/** Walls with their shadow, windows and the balcony railing. */
export const WALLS = `<g pointer-events="none"><g class="wsh"><path d="${OUTER}" stroke-width="21" transform="translate(0 2)" opacity=".5"/><path d="${INNER}" stroke-width="17" transform="translate(0 2)" opacity=".5"/><path d="${OUTER}" stroke-width="15" transform="translate(0 3)"/><path d="${INNER}" stroke-width="11" transform="translate(0 3)"/></g><path class="win1" d="${WINDOWS}"/><path class="wo" d="${OUTER}"/><path class="wi" d="${INNER}"/><path class="win2" d="${WINDOWS}"/><path class="rail" d="M65 899V935H1245V783"/></g>`;

/** Doors: the leaf (closed) and its swing. The front door's leaf opens when the door sensor is on. */
export const DOORS = [
  { id: 'front', leaf: 'M455 75H540', arc: 'M455 75A85 85 0 0 0 540 160' },
  { id: 'bath', leaf: 'M800 268V193', arc: 'M725 268A75 75 0 0 1 800 193' },
  { id: 'office', leaf: 'M870 428V503', arc: 'M795 428A75 75 0 0 0 870 503' },
  { id: 'bed', leaf: 'M945 340H1015', arc: 'M1015 340A70 70 0 0 1 945 410' },
  { id: 'laundry', leaf: 'M293 755V823', arc: 'M225 755A68 68 0 0 0 293 823' },
];

/** Snow and rain on the balcony: 70 flakes and drops at fixed pseudo-random spots, the same every time. */
export const PRECIPITATION = (() => {
  let seed = 7;
  const rnd = () => {
    seed = (16807 * seed) % 2147483647;
    return seed / 2147483647;
  };
  let out = '';
  for (let i = 0; i < 70; i++) {
    const x = (70 + 1170 * rnd()).toFixed(0);
    const y = (740 + 195 * rnd()).toFixed(0);
    const delay = -8 * rnd();
    const dur = 5 + 4 * rnd();
    out += `<circle class="sn" cx="${x}" cy="${y}" r="${(1.6 + 1.6 * rnd()).toFixed(1)}" style="animation-delay:${delay.toFixed(2)}s;animation-duration:${dur.toFixed(2)}s"/>`;
    out += `<path class="rn" d="M${x} ${y}l-2 11" style="animation-delay:${(delay / 3).toFixed(2)}s;animation-duration:${(dur / 6).toFixed(2)}s"/>`;
  }
  return out;
})();

/**
 * Light from a room spills through its doorways and fades out in the next room: one mask per room
 * (or the open-plan group), "mk-<room>" or "mk-open": the room's floor plus the light coming in.
 */
export function spillMasks(rooms) {
  const HALL = [550, 268, 945, 428];
  // Doorways x1 y1 x2 y2, then the room on each side with the box the light may reach in it.
  const DOORWAYS = [
    [725, 268, 800, 268, 'bathroom', [550, 75, 820, 268], 'hallway', HALL],
    [795, 428, 870, 428, 'office', [715, 428, 945, 735], 'hallway', HALL],
    [945, 340, 945, 410, 'bedroom', [945, 268, 1245, 735], 'hallway', HALL],
    [225, 755, 293, 755, 'balcony', [65, 755, 300, 935], 'kitchen', [70, 265, 300, 755]],
  ];
  const group = (id) => (OPEN_PLAN.indexOf(id) > -1 ? 'open' : id);
  const D = 190; // how far the light reaches
  // The part of polygon P inside rectangle R.
  const cut = (P, R) => {
    [
      [0, 1, R[0]],
      [0, -1, -R[2]],
      [1, 1, R[1]],
      [1, -1, -R[3]],
    ].forEach(([ax, sg, lim]) => {
      const o = [];
      P.forEach((p, i) => {
        const q = P[(i + 1) % P.length];
        const fp = sg * p[ax] >= lim;
        const fq = sg * q[ax] >= lim;
        if (fp) o.push(p);
        if (fp !== fq) {
          const t = (lim / sg - p[ax]) / (q[ax] - p[ax]);
          o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
        }
      });
      P = o;
    });
    return P;
  };
  const spill = {};
  let gi = 0;
  let defs = '';
  DOORWAYS.forEach((d) =>
    [
      [d[4], d[6], d[7]],
      [d[6], d[4], d[5]],
    ].forEach(([from, to, R]) => {
      const g = group(from);
      if (g === group(to)) return;
      const tx = d[2] - d[0];
      const ty = d[3] - d[1];
      const L = Math.hypot(tx, ty);
      const ux = tx / L;
      const uy = ty / L;
      const cx = (d[0] + d[2]) / 2;
      const cy = (d[1] + d[3]) / 2;
      let nx = -uy;
      let ny = ux;
      if (((R[0] + R[2]) / 2) * nx + ((R[1] + R[3]) / 2) * ny < cx * nx + cy * ny) {
        nx = -nx;
        ny = -ny;
      }
      const id = `spg${gi++}`;
      // three fans of growing width stack into one with soft sides
      defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${cx}" y1="${cy}" x2="${cx + nx * D}" y2="${cy + ny * D}"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
      [0.25, 0.55, 0.9].forEach((k) => {
        const f = D * k;
        const P = cut(
          [
            [d[0], d[1]],
            [d[2], d[3]],
            [d[2] + nx * D + ux * f, d[3] + ny * D + uy * f],
            [d[0] + nx * D - ux * f, d[1] + ny * D - uy * f],
          ],
          R,
        );
        if (P.length > 2) (spill[g] = spill[g] || []).push(`<polygon fill="url(#${id})" points="${P.map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' ')}"/>`);
      });
    }),
  );
  ['open'].concat(rooms.filter((r) => OPEN_PLAN.indexOf(r.id) < 0).map((r) => r.id)).forEach((g) => {
    const own = rooms
      .filter((r) => group(r.id) === g)
      .map((r) => `<polygon fill="#fff" points="${points(r.poly)}"/>`)
      .join('');
    defs += `<mask id="mk-${g}" maskUnits="userSpaceOnUse" x="0" y="0" width="1400" height="1100">${own}${(spill[g] || []).join('')}</mask>`;
  });
  return defs;
}

// Sunlight and motion ripples in these rooms clip to the open-plan shape; in any other room, to its own.
const CLIP_OPEN = ['kitchen', 'living', 'hallway'];
const clipOf = (room) => (CLIP_OPEN.indexOf(room.id) > -1 ? 'cl-open' : `cl-${room.id}`);

// Openings light comes through: the windows and the balcony's open sides.
const OPENINGS = [
  [82, 755, 212, 755],
  [330, 838, 715, 838],
  [715, 780, 715, 838],
  [750, 735, 945, 735],
  [960, 735, 1220, 735],
  [1245, 620, 1245, 665],
  [65, 899, 65, 935],
  [65, 935, 1245, 935],
  [1245, 783, 1245, 935],
];

/**
 * Each opening with the unit normal pointing outside (nx, ny), whether it opens onto the balcony
 * from outside (bal), and the clip of the room the light falls into ('' for none).
 */
export function sunOpenings(rooms) {
  const at = (x, y) => rooms.find((r) => r.id !== 'laundry' && inPolygon([x, y], r.poly));
  return OPENINGS.map(([x1, y1, x2, y2]) => {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    let nx = y2 - y1;
    let ny = x1 - x2;
    const L = Math.hypot(nx, ny);
    nx /= L;
    ny /= L;
    const a = at(mx + nx * 8, my + ny * 8);
    const b = at(mx - nx * 8, my - ny * 8);
    let room = b;
    if ((a && a.id !== 'balcony') || !b) {
      room = a;
      nx = -nx;
      ny = -ny;
    }
    return { x1, y1, x2, y2, nx, ny, bal: !!room && room.id === 'balcony', clip: !room ? '' : clipOf(room) };
  });
}

/** A light patch per opening ("sp<i>", gradient "sg<i>"); the card shapes and colours them. */
export const sunlightSvg = (openings) =>
  `<g class="glow" id="sunp">${openings
    .map((o, i) => `<linearGradient id="sg${i}" gradientUnits="userSpaceOnUse"><stop offset="0"/><stop offset=".55"/><stop offset="1"/></linearGradient><g clip-path="url(#${o.clip})"><polygon id="sp${i}" fill="url(#sg${i})" points=""/></g>`)
    .join('')}</g>`;

/** A ripple circle ("rp<room index>") in the middle of each room with motion or presence sensors. */
export const ripplesSvg = (rooms) =>
  `<g class="glow">${rooms
    .map((r, ri) => {
      if (!(r.presence || []).length) return '';
      const xs = r.poly.map((p) => p[0]);
      const ys = r.poly.map((p) => p[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      return `<g clip-path="url(#${clipOf(r)})"><circle class="rip" id="rp${ri}" cx="${cx}" cy="${cy}" r="30"/></g>`;
    })
    .join('')}</g>`;
