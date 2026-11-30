// City dots on public/images/portal/us-map.svg, in the map's own units.
// They're kept out of the SVG so the land can stretch while the dots stay round.

/** Where the land sits in those units; the SVG's viewBox is cropped to it. */
export const US_MAP_LAND = { x: 103.34, y: 40, width: 1233.32, height: 780 };

/** `pulse` is when (in seconds) the ring that pulses out of each dot starts. */
export const US_MAP_DOTS: { x: number; y: number; pulse: number }[] = [
  { x: 207.4, y: 83.7, pulse: 0 },
  { x: 124.8, y: 366.6, pulse: 0.29 },
  { x: 193.2, y: 500.2, pulse: 0.58 },
  { x: 338.4, y: 548.2, pulse: 0.87 },
  { x: 529.6, y: 382.8, pulse: 1.16 },
  { x: 713.5, y: 601.7, pulse: 1.45 },
  { x: 749.8, y: 692.1, pulse: 1.74 },
  { x: 688.7, y: 676.5, pulse: 2.03 },
  { x: 791, y: 234.5, pulse: 2.32 },
  { x: 917.7, y: 320, pulse: 2.61 },
  { x: 1016.1, y: 295.3, pulse: 2.9 },
  { x: 1018.5, y: 555.3, pulse: 0.19 },
  { x: 1160.2, y: 775.3, pulse: 0.48 },
  { x: 1166.3, y: 374.4, pulse: 0.77 },
  { x: 1201.4, y: 334.7, pulse: 1.06 },
  { x: 1222, y: 306.5, pulse: 1.35 },
  { x: 1273, y: 242.5, pulse: 1.64 },
  { x: 1026.9, y: 365.7, pulse: 1.93 },
  { x: 1097.9, y: 499.1, pulse: 2.22 },
  { x: 379.3, y: 332.1, pulse: 2.51 },
];
