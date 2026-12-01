// Emberwild — tuning constants. One file, one job: every number the rules use lives here
// so balancing never means hunting through the simulation or the renderer.

export const VIEW = { width: 1280, height: 720 };

export const WORLD = { width: 2600, height: 1800 };

export const DAY_LENGTH = 90; // seconds per full day+night cycle
export const NIGHT_START = 0.52; // dayT at which dusk begins
export const NIGHT_END = 0.94; // dayT at which dawn breaks

export const PLAYER = {
  radius: 20,
  speed: 215,
  maxHp: 100,
  maxHunger: 100,
  hungerDrain: 100 / 260, // full belly lasts ~4m20s of play
  starveDps: 2.5,
  healNearFire: 2.0,
  attackRange: 78,
  attackArc: 1.9, // radians of the spear swing
  attackDamage: 34,
  attackCooldown: 0.38,
  gatherRange: 96,
  eatHunger: 34,
};

export const TREE = { hits: 3, wood: 3, radius: 26 };
export const ROCK = { hits: 3, stone: 3, radius: 24 };
export const BUSH = { berries: 2, regrowSeconds: 26, radius: 22 };

export const COST = {
  campfire: { wood: 5, stone: 2 },
  spikes: { wood: 4, stone: 0 },
};

export const FIRE = { lightRadius: 300, healRadius: 150, wolfKeepOut: 110 };
export const SPIKE = { damage: 26, radius: 30, slowSeconds: 1.2 };

export const WOLF = {
  radius: 17,
  baseHp: 60,
  hpPerDay: 12,
  speed: 132,
  speedPerDay: 6,
  lungeRange: 130, // inside this range a wolf sprints at the survivor
  lungeMultiplier: 1.4,
  damage: 9,
  damagePerDay: 1,
  attackCooldown: 0.7,
  aggroRange: 620,
  meatDrop: 2,
};

export const SCORE = { perDay: 100, perWolf: 25, perGather: 2, perBuild: 15 };

export const COLORS = {
  grassA: '#5d8a4a',
  grassB: '#547f43',
  grassC: '#679452',
  dirt: '#8a6b48',
  dirtDark: '#77593c',
  water: '#3f7fa8',
  waterDeep: '#2f6b90',
  pine: '#2e5d33',
  pineDark: '#24492a',
  oak: '#4d7a35',
  oakTrunk: '#6b4a2b',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  berry: '#c93a5e',
  flowerA: '#e8b4d0',
  flowerB: '#f2d06b',
  hudBg: 'rgba(12, 18, 12, 0.72)',
  hudEdge: 'rgba(255, 235, 180, 0.35)',
  hp: '#e5484d',
  hunger: '#f5a524',
  stamina: '#7cc7ff',
  gold: '#ffd166',
  cream: '#f4ead2',
  ink: '#1d2416',
};
