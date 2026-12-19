// Floor outlines, label positions and radiator lines, in plan coordinates.
// Joined by stable room ID so dashboard order does not affect the geometry.
export const SHAPES = {
  kitchen: {
    chip: [212, 712],
    chipP: [190, 560],
    poly: [[70, 265], [390, 265], [390, 655], [300, 655], [300, 755], [70, 755]],
  },
  living: {
    chip: [500, 705],
    chipP: [560, 712],
    poly: [[390, 265], [550, 265], [550, 428], [715, 428], [715, 838], [300, 838], [300, 655], [390, 655]],
    radiator: [397, 829, 617, 829],
  },
  hallway: {
    chip: [655, 352],
    poly: [[550, 268], [945, 268], [945, 428], [550, 428]],
  },
  entry: {
    chip: [440, 232],
    poly: [[330, 75], [550, 75], [550, 265], [330, 265]],
  },
  bathroom: {
    chip: [685, 212],
    poly: [[550, 75], [820, 75], [820, 268], [550, 268]],
    radiator: [811, 92, 811, 162],
  },
  office: {
    chip: [830, 590],
    chipP: [745, 600],
    poly: [[715, 428], [945, 428], [945, 735], [715, 735]],
    radiator: [800, 726, 880, 726],
  },
  bedroom: {
    chip: [1090, 668],
    poly: [[945, 268], [1245, 268], [1245, 735], [945, 735]],
    radiator: [1020, 728, 1170, 728],
  },
  laundry: {
    no_daylight: true,
    chip: [240, 130],
    chipP: [268, 169],
    poly: [[110, 90], [318, 90], [318, 248], [110, 248]],
  },
  balcony: {
    outdoor: true,
    chip: [505, 888],
    chipP: [990, 838],
    poly: [[65, 755], [300, 755], [300, 838], [715, 838], [715, 735], [1245, 735], [1245, 935], [65, 935]],
  },
};
