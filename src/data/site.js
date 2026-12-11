// Site layout and room table. Numbers are first guesses, tune freely.
export const GRID = { w: 6, h: 6 };
export const ELEVATOR = { x: 2, y: 2 };
export const DEPTHS = [0, -1, -2];
export const START_FUNDING = 1500;
export const DIG = { cost: 800, mins: 240 };   // opens depth -2

// zone: surface = depth 0, under = -1 or -2, deep = -2, all = any depth
// beds: people a finished room sleeps, by kind (staff, dclass)
const room = (id, w, h, zone, cost, mins, fixed = false, beds = null) => {
  const key = 'room' + id[0].toUpperCase() + id.slice(1);
  return [id, { w, h, zone, cost, mins, fixed, beds, nameKey: key, descKey: key + 'Desc' }];
};
export const ROOMS = Object.fromEntries([
  room('elevator', 1, 1, 'all', 0, 0, true),
  room('admin', 1, 1, 'surface', 0, 0, true),
  room('visitors', 1, 1, 'surface', 0, 0, true),
  room('delivery', 1, 1, 'surface', 0, 0, true),
  room('offices', 1, 1, 'surface', 150, 30),
  room('corridor', 1, 1, 'under', 20, 5),
  room('security', 1, 1, 'under', 150, 30),
  room('quarters', 1, 1, 'under', 120, 30, false, { staff: 4 }),
  room('dblock', 1, 1, 'under', 150, 45, false, { dclass: 6 }),
  room('lab', 1, 1, 'under', 250, 60),
  room('cellSafe', 1, 1, 'under', 200, 60),
  room('cellHumanoid', 1, 1, 'under', 350, 120),
  room('vaultKeter', 2, 2, 'deep', 1200, 480),
]);

export const FIXED = [
  ...DEPTHS.map(depth => ({ type: 'elevator', depth, ...ELEVATOR })),
  { type: 'admin', depth: 0, x: 2, y: 1 },
  { type: 'visitors', depth: 0, x: 1, y: 2 },
  { type: 'delivery', depth: 0, x: 3, y: 2 },
];
