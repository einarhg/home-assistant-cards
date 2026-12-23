// House style: the page background follows the sun (sun.sun elevation).

/** Top and bottom colour of the background gradient for each phase of the day. */
export const SKY = {
  day: ['#1d3f72', '#4a86c4'],
  golden: ['#2a2f66', '#b86a52'],
  dusk: ['#141b3d', '#6a3a62'],
  night: ['#060b1c', '#101c3a'],
};

/** Phase of the day from the sun's elevation in degrees. No reading counts as night. */
export const skyPhase = (elevation: unknown) => {
  const e = elevation != null ? parseFloat(String(elevation)) : -30;
  return e >= 15 ? 'day' : e >= 2 ? 'golden' : e >= -6 ? 'dusk' : 'night';
};

/** CSS background for a phase. */
export const skyGradient = (phase: keyof typeof SKY) => `linear-gradient(180deg,${SKY[phase][0]},${SKY[phase][1]})`;
