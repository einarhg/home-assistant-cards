// Where the moon is and how much of it is lit (after suncalc): a pure function of time and place.

/** Moon altitude and azimuth in degrees (azimuth from north, clockwise) and lit fraction 0–1, at time `ms`. */
export function moonPosition(ms: number, lat: number, lon: number) {
  const rad = Math.PI / 180;
  const d = ms / 864e5 - 0.5 + 2440588 - 2451545; // days since J2000
  const e = rad * 23.4397; // obliquity of the Earth
  const L = rad * (218.316 + 13.176396 * d);
  const M = rad * (134.963 + 13.064993 * d);
  const F = rad * (93.272 + 13.22935 * d);
  const l = L + rad * 6.289 * Math.sin(M);
  const b = rad * 5.128 * Math.sin(F);
  const dist = 385001 - 20905 * Math.cos(M);
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  const phi = rad * lat;
  const H = rad * (280.16 + 360.9856235 * d) + rad * lon - ra;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  const Ms = rad * (357.5291 + 0.98560028 * d);
  const Ls = Ms + rad * (1.9148 * Math.sin(Ms) + 0.02 * Math.sin(2 * Ms) + 3e-4 * Math.sin(3 * Ms)) + rad * 102.9372 + Math.PI;
  const sdec = Math.asin(Math.sin(e) * Math.sin(Ls));
  const sra = Math.atan2(Math.sin(Ls) * Math.cos(e), Math.cos(Ls));
  const pa = Math.acos(Math.sin(sdec) * Math.sin(dec) + Math.cos(sdec) * Math.cos(dec) * Math.cos(sra - ra));
  const inc = Math.atan2(149598e3 * Math.sin(pa), dist - 149598e3 * Math.cos(pa));
  return { alt: alt / rad, az: az / rad + 180, frac: (1 + Math.cos(inc)) / 2 };
}
