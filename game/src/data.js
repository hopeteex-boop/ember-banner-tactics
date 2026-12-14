// Ember Banner Tactics — static game data: terrain, unit classes, the three
// campaign battles and the level-up upgrade pool. No logic lives here beyond
// tiny lookup helpers, so balance can be tuned without touching the engine.

export const COLS = 12;
export const ROWS = 9;

// Terrain table. `cost` is movement points to enter (Infinity = impassable),
// `evade` subtracts from an attacker's hit chance, `def` subtracts from
// damage taken, `blocksLos` stops ranged attacks, `heal`/`burn` apply at the
// start of the standing unit's activation.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, evade: 0, def: 0, blurb: 'Open ground. No bonuses.' },
  r: { name: 'Road', cost: 1, evade: 0, def: 0, blurb: 'Packed dirt road. Fast and exposed.' },
  F: { name: 'Pine Forest', cost: 2, evade: 20, def: 1, blurb: '+20 evade, +1 defense. Costs 2 to enter.' },
  H: { name: 'Hill', cost: 2, evade: 10, def: 1, blurb: '+10 evade, +1 defense. Ranged units on a hill: +10 accuracy, +1 range.' },
  '~': { name: 'River', cost: 3, evade: -10, def: 0, blurb: 'Slow wading (cost 3) and easy to hit: -10 evade.' },
  '=': { name: 'Bridge', cost: 1, evade: 0, def: 0, blurb: 'A wooden bridge over the river. A chokepoint.' },
  '#': { name: 'Stone Wall', cost: Infinity, evade: 0, def: 0, blocksLos: true, blurb: 'Impassable. Blocks ranged line of sight.' },
  R: { name: 'Ruins', cost: 2, evade: 15, def: 2, blurb: 'Broken masonry: +15 evade, +2 defense. Costs 2 to enter.' },
  T: { name: 'Fort', cost: 1, evade: 10, def: 3, heal: 4, blurb: '+10 evade, +3 defense, heals 4 HP each activation.' },
  L: { name: 'Lava', cost: 2, evade: 0, def: 0, burn: 6, blurb: 'Molten rock: 6 damage at the start of your activation.' },
  B: { name: 'Banner Stone', cost: 1, evade: 10, def: 2, blurb: 'The old banner stone. End a hero activation here to seize it.' },
  b: { name: 'Brazier', cost: Infinity, evade: 0, def: 0, blurb: 'A cult brazier, belching ash. Impassable.' },
  g: { name: 'Gate Stones', cost: 1, evade: 5, def: 1, blurb: 'Worn gate flagstones: +5 evade, +1 defense.' },
};

// Unit classes. Heroes first, then the ash-cult enemy roster. `rmin`/`rmax`
// are the attack range band in Manhattan tiles; `init` decides turn order.
export const CLASSES = {
  knight: {
    name: 'Knight', hero: true, hp: 36, atk: 11, def: 5, move: 4, init: 6, rmin: 1, rmax: 1,
    color: '#3f7fbf', dark: '#274e78', accent: '#ffd75e', icon: 'K',
    ability: { id: 'shieldwall', name: 'Shield Wall', cd: 2, blurb: '+4 defense until next round. Ends activation.' },
    trait: 'Guard aura: adjacent allies take 3 less damage.',
  },
  ranger: {
    name: 'Ranger', hero: true, hp: 25, atk: 10, def: 2, move: 5, init: 9, rmin: 2, rmax: 3,
    color: '#4d9e57', dark: '#2e6336', accent: '#e8f2c8', icon: 'R',
    ability: { id: 'aimed', name: 'Aimed Shot', cd: 2, blurb: 'Next shot: +25 accuracy, +4 damage.' },
    trait: 'Longbow range 2-3. Hills grant +1 range and +10 accuracy.',
  },
  pyro: {
    name: 'Pyromancer', hero: true, hp: 23, atk: 12, def: 1, move: 4, init: 7, rmin: 2, rmax: 3,
    color: '#c8542e', dark: '#7e3218', accent: '#ffb03a', icon: 'P',
    ability: { id: 'fireball', name: 'Fireball', cd: 3, blurb: 'Hurl a fireball: 3x3 area, 9 damage, cannot miss.' },
    trait: 'Fireball scorches a 3x3 area and ignores cover.',
  },
  cleric: {
    name: 'Cleric', hero: true, hp: 27, atk: 8, def: 3, move: 4, init: 5, rmin: 1, rmax: 2,
    color: '#e6ddc4', dark: '#9a8c66', accent: '#f4c542', icon: 'C',
    ability: { id: 'heal', name: 'Mend', cd: 1, blurb: 'Heal an ally in range 1-2 for 13 HP.' },
    trait: 'Mend keeps the banner company standing.',
  },
  rogue: {
    name: 'Rogue', hero: true, hp: 27, atk: 10, def: 2, move: 6, init: 11, rmin: 1, rmax: 1,
    color: '#6b4d9e', dark: '#402c63', accent: '#c9a7ff', icon: 'G',
    ability: { id: 'dash', name: 'Dash', cd: 2, blurb: '+3 movement this activation, then still attack.' },
    trait: 'Backstab: +5 damage and +15 accuracy from behind a foe.',
  },
  brute: {
    name: 'Ash Brute', hero: false, hp: 32, atk: 12, def: 3, move: 4, init: 4, rmin: 1, rmax: 1,
    color: '#8a5a44', dark: '#553626', accent: '#ff8a5c', icon: 'B',
    trait: 'A hulking cult enforcer with a cleaver.',
  },
  archer: {
    name: 'Cult Archer', hero: false, hp: 21, atk: 9, def: 1, move: 4, init: 8, rmin: 2, rmax: 3,
    color: '#7a3b4f', dark: '#4c2431', accent: '#ff9db4', icon: 'A',
    trait: 'Shoots from cover; weak up close.',
  },
  cultist: {
    name: 'Ash Cultist', hero: false, hp: 21, atk: 11, def: 1, move: 4, init: 7, rmin: 2, rmax: 3,
    color: '#4a3a5e', dark: '#2c2138', accent: '#ff7a3c', icon: 'U',
    trait: 'Hurls ember bolts and keeps its distance.',
  },
  hound: {
    name: 'Ash Hound', hero: false, hp: 17, atk: 9, def: 0, move: 7, init: 12, rmin: 1, rmax: 1,
    color: '#5c4a3a', dark: '#362a20', accent: '#ffb03a', icon: 'H',
    trait: 'Very fast, fragile, strikes first.',
  },
  captain: {
    name: 'Ash Captain', hero: false, hp: 54, atk: 14, def: 5, move: 4, init: 6, rmin: 1, rmax: 1,
    color: '#93392e', dark: '#5c2018', accent: '#ffd75e', icon: '★',
    trait: 'Boss. Rallies nearby cultists: +3 attack for 2 rounds.',
  },
};

export const HERO_ORDER = ['knight', 'ranger', 'pyro', 'cleric', 'rogue'];
export const HERO_NAMES = {
  knight: 'Ser Brannock', ranger: 'Wren', pyro: 'Sable', cleric: 'Mother Ilya', rogue: 'Pip',
};

// The three campaign battles. Map rows are COLS wide, ROWS tall; hero and
// enemy spawns are [classId, x, y].
export const BATTLES = [
  {
    id: 'ford',
    title: 'Battle 1 · Ashen Ford',
    objective: 'Rout the ash cultists at the ford',
    kind: 'rout',
    intro: 'Cultists hold the far bank of the Ashen Ford. Cross the bridge, use the hills and pines, and rout them before they burn the mill road.',
    map: [
      '..F....~..F.',
      '.F..H..~....',
      '....H..~....',
      '..F....~..F.',
      'rrrrrr==rrrr',
      '....F..~....',
      '.H.....~..H.',
      '....F..~.F..',
      '..F....~....',
    ],
    heroes: [['knight', 3, 4], ['ranger', 2, 3], ['pyro', 1, 5], ['cleric', 2, 5], ['rogue', 3, 6]],
    enemies: [['brute', 8, 4], ['archer', 9, 1], ['hound', 8, 3], ['cultist', 10, 5], ['brute', 9, 6], ['hound', 8, 5]],
  },
  {
    id: 'ruins',
    title: 'Battle 2 · Pinewatch Ruins',
    objective: 'Seize the Banner Stone ✦',
    kind: 'seize',
    intro: 'The old watchtower ruins guard the Banner Stone. Walls block arrows and bolts — fight through the pines and plant the banner again — end a hero activation on the Banner Stone (✦) to seize it.',
    map: [
      '.FF...#...F.',
      '.F..R.#.R...',
      '....R...##..',
      '..F...T...F.',
      '.r.rr.B.rr..',
      '..F...T...F.',
      '....R...##..',
      '.F..R.#.R...',
      '.FF...#...F.',
    ],
    heroes: [['knight', 2, 4], ['ranger', 1, 3], ['pyro', 1, 5], ['cleric', 0, 4], ['rogue', 2, 6]],
    enemies: [['brute', 7, 4], ['archer', 10, 2], ['cultist', 10, 6], ['hound', 8, 4], ['brute', 9, 5], ['cultist', 10, 3], ['hound', 7, 7]],
  },
  {
    id: 'keep',
    title: 'Battle 3 · Ember Keep Gate',
    objective: 'Defeat the Ash Captain',
    kind: 'boss',
    intro: 'Lava channels guard the Ember Keep gate, and the Ash Captain rallies his hounds beneath the braziers. Break his guard and end the burning.',
    map: [
      '..F..LL..b..',
      '.H...LL....F',
      '....bLL..R..',
      '..F..LL.....',
      'rrgggggggg..',
      '..F..LL.....',
      '....bLL..R..',
      '.H...LL....F',
      '..F..LL..b..',
    ],
    heroes: [['knight', 3, 4], ['ranger', 2, 3], ['pyro', 1, 5], ['cleric', 2, 5], ['rogue', 3, 6]],
    enemies: [['captain', 9, 4], ['hound', 8, 3], ['hound', 8, 5], ['cultist', 10, 2], ['archer', 10, 6], ['brute', 8, 4], ['cultist', 10, 4]],
  },
];

// Level-up choices offered between battles; three are drawn per hero.
export const UPGRADES = [
  { id: 'might', name: '+2 Attack', blurb: 'Hit harder with every strike.', apply: (u) => { u.atk += 2; } },
  { id: 'vigor', name: '+8 Max HP', blurb: 'Tougher, and heal 8 now.', apply: (u) => { u.maxhp += 8; u.hp += 8; } },
  { id: 'armor', name: '+1 Defense', blurb: 'Shrug off more damage.', apply: (u) => { u.def += 1; } },
  { id: 'swift', name: '+1 Movement', blurb: 'Reach farther each activation.', apply: (u) => { u.move += 1; } },
  { id: 'keen', name: '+10 Accuracy', blurb: 'Shots and strikes land more often.', apply: (u) => { u.acc += 10; } },
  { id: 'fleet', name: '+2 Initiative', blurb: 'Act earlier in the turn order.', apply: (u) => { u.init += 2; } },
  { id: 'mend', name: 'Full Mend', blurb: 'Restore all HP right now.', apply: (u) => { u.hp = u.maxhp; } },
];

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return TERRAIN['#'];
  return TERRAIN[map[y][x]] || TERRAIN['.'];
}
export function tileChar(map, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
  return map[y][x];
}
