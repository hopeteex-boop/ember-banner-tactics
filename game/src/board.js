// Ember Banner Tactics — board mathematics: seeded RNG, movement ranges and
// paths (Dijkstra over terrain costs), line of sight, attack bands and the
// combat forecast that both the UI and the enemy AI reason with.

import { COLS, ROWS, TERRAIN, tileChar, terrainAt } from './data.js';

// Deterministic mulberry32 RNG so a seed always replays the same battle.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

export function unitAt(units, x, y) {
  return units.find((u) => !u.dead && u.x === x && u.y === y) || null;
}

// Dijkstra from a unit's tile. Enemies block passage entirely; allies may be
// passed through but not stopped on. Returns a Map key -> {x, y, cost, prev}
// for every tile the unit can END its move on (including staying put).
export function moveRange(map, units, unit, bonusMove = 0) {
  const budget = unit.move + bonusMove;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(map, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // enemies block
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x: nx, y: ny, cost, prev: cur };
        best.set(k, node);
        frontier.push(node);
      }
    }
  }
  // Strip tiles occupied by allies (pass-through only) and keep the start.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(units, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Reconstruct the tile-by-tile path to a node from moveRange.
export function pathTo(node) {
  const path = [];
  let cur = node;
  while (cur) { path.unshift({ x: cur.x, y: cur.y }); cur = cur.prev; }
  return path;
}

// Line of sight for ranged attacks: sample along the segment; a wall tile
// strictly between the endpoints blocks the shot.
export function hasLos(map, ax, ay, bx, by) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 4;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.round(ax + (bx - ax) * t);
    const y = Math.round(ay + (by - ay) * t);
    if ((x === ax && y === ay) || (x === bx && y === by)) continue;
    if (terrainAt(map, x, y).blocksLos) return false;
  }
  return true;
}

// Effective attack band from a tile: hills extend ranged units by 1.
export function rangeBand(map, unit, x, y) {
  let rmax = unit.rmax;
  if (unit.rmax > 1 && tileChar(map, x, y) === 'H') rmax += 1;
  return { rmin: unit.rmin, rmax };
}

export function canAttackFrom(map, unit, fx, fy, target) {
  const d = manhattan(fx, fy, target.x, target.y);
  const band = rangeBand(map, unit, fx, fy);
  if (d < band.rmin || d > band.rmax) return false;
  if (d > 1 && !hasLos(map, fx, fy, target.x, target.y)) return false;
  return true;
}

// Every tile a unit could strike from a given tile (for the red overlay).
export function attackTiles(map, unit, fx, fy) {
  const band = rangeBand(map, unit, fx, fy);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = manhattan(fx, fy, x, y);
      if (d < band.rmin || d > band.rmax) continue;
      if (d > 1 && !hasLos(map, fx, fy, x, y)) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

// Is the attacker striking the defender from behind (against its facing)?
export function isBackstab(att, def, fx, fy) {
  if (att.cls !== 'rogue') return false;
  const dx = Math.sign(fx - def.x), dy = Math.sign(fy - def.y);
  return dx === -def.face.x && dy === -def.face.y && (dx !== 0 || dy !== 0);
}

// Another ally of the attacker standing next to the defender = flanking.
export function isFlanking(units, att, def) {
  return units.some((u) => !u.dead && u !== att && u.side === att.side &&
    manhattan(u.x, u.y, def.x, def.y) === 1);
}

// Knight guard aura: an allied knight adjacent to the defender.
export function guardAura(units, def) {
  return units.some((u) => !u.dead && u !== def && u.side === def.side &&
    u.cls === 'knight' && manhattan(u.x, u.y, def.x, def.y) === 1);
}

// The full combat forecast. Returns hit chance, damage, crit chance and a
// list of human-readable modifiers so the UI (and the combat log after a
// miss) can explain exactly why a shot landed or whiffed.
export function forecast(map, units, att, def, fx, fy, opts = {}) {
  const mods = [];
  let hit = 85 + (att.acc || 0);
  if (att.acc) mods.push(`+${att.acc} accuracy (training)`);
  const defTerrain = terrainAt(map, def.x, def.y);
  if (defTerrain.evade !== 0) {
    hit -= defTerrain.evade;
    mods.push(`${defTerrain.evade > 0 ? '-' : '+'}${Math.abs(defTerrain.evade)} hit: ${defTerrain.name.toLowerCase()} ${defTerrain.evade > 0 ? 'cover' : 'exposure'}`);
  }
  if (att.rmax > 1 && tileChar(map, fx, fy) === 'H') {
    hit += 10;
    mods.push('+10 hit: high ground');
  }
  const flank = isFlanking(units, att, def);
  if (flank) { hit += 10; mods.push('+10 hit: flanking ally'); }
  const back = isBackstab(att, def, fx, fy);
  if (back) { hit += 15; mods.push('+15 hit: backstab'); }
  if (opts.aimed) { hit += 25; mods.push('+25 hit: Aimed Shot'); }

  let dmg = att.atk + (att.rally || 0);
  if (att.rally) mods.push(`+${att.rally} damage: rallied`);
  dmg -= def.def;
  if (defTerrain.def) { dmg -= defTerrain.def; mods.push(`-${defTerrain.def} damage: ${defTerrain.name.toLowerCase()}`); }
  if (guardAura(units, def)) { dmg -= 3; mods.push('-3 damage: Knight guard aura'); }
  if (def.shieldWall) { dmg -= 4; mods.push('-4 damage: Shield Wall'); }
  if (flank) { dmg += 2; mods.push('+2 damage: flanking'); }
  if (back) { dmg += 5; mods.push('+5 damage: backstab'); }
  if (opts.aimed) { dmg += 4; mods.push('+4 damage: Aimed Shot'); }

  hit = Math.max(5, Math.min(98, hit));
  dmg = Math.max(1, dmg);
  const crit = back ? 25 : 10;

  // Counterattack forecast if the defender survives and can reach back.
  let counter = null;
  if (!opts.noCounter && canAttackFrom(map, def, def.x, def.y, { x: fx, y: fy })) {
    const c = forecast(map, units, def, { ...att, x: fx, y: fy }, def.x, def.y, { noCounter: true });
    counter = { hit: c.hit, dmg: c.dmg };
  }
  return { hit, dmg, crit, mods, flank, back, counter, defTerrain: defTerrain.name };
}

// Fireball damage: flat, ignores cover, reduced only by raw defense/2.
export function fireballDamage(def) {
  return Math.max(3, 9 - Math.floor(def.def / 2));
}

export { TERRAIN, terrainAt, tileChar };
