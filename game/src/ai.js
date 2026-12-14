// Ember Banner Tactics — enemy AI. For each activation the AI enumerates every
// reachable tile and every target attackable from it, scores the outcome with
// the same forecast math the player sees, and picks the best plan. The same
// planner powers the on-board "intent" markers, so what the player is shown
// is what the enemy will actually try to do.

import { moveRange, canAttackFrom, forecast, manhattan, terrainAt, tileChar } from './board.js';

function tileScore(map, unit, x, y) {
  const t = terrainAt(map, x, y);
  let score = t.evade * 0.22 + t.def * 1.6;
  if (t.burn) score -= 26; // never willingly stand in lava
  if (t.heal) score += 5;
  if (unit.rmax > 1 && tileChar(map, x, y) === 'H') score += 4; // high ground
  return score;
}

function targetValue(hero) {
  // Prefer finishing wounded heroes and soft, valuable back-liners.
  let value = 10;
  if (hero.hp <= 12) value += 14;
  value += (hero.maxhp - hero.hp) * 0.35; // focus the wounded
  value += Math.max(0, 5 - hero.def) * 1.4; // low defense first
  if (hero.cls === 'cleric') value += 7; // kill the healer
  if (hero.cls === 'pyro') value += 5;
  if (hero.cls === 'ranger') value += 4;
  return value;
}

// planFor(state, unit) -> { dest:{x,y}, node, target|null, rally:boolean, score }
export function planFor(state, unit) {
  const { map, units } = state;
  const heroes = units.filter((u) => !u.dead && u.side === 'hero');
  const range = moveRange(map, units, unit);
  let best = null;

  const consider = (plan) => {
    if (!best || plan.score > best.score) best = plan;
  };

  for (const node of range.values()) {
    const ground = tileScore(map, unit, node.x, node.y);
    for (const hero of heroes) {
      if (!canAttackFrom(map, unit, node.x, node.y, hero)) continue;
      const f = forecast(map, units, unit, hero, node.x, node.y);
      const expected = (f.hit / 100) * f.dmg * (1 + (f.crit / 100) * 0.5);
      let score = expected * 3 + targetValue(hero) + ground;
      if (f.dmg >= hero.hp) score += 60 * (f.hit / 100); // a kill is king
      if (f.counter) score -= (f.counter.hit / 100) * f.counter.dmg * 1.7;
      // Ranged cultists and archers keep their distance from melee heroes.
      if (unit.rmax > 1) {
        const nearest = Math.min(...heroes.map((h) => manhattan(node.x, node.y, h.x, h.y)));
        if (nearest <= 1) score -= 12;
        else if (nearest >= 3) score += 3;
      }
      consider({ dest: { x: node.x, y: node.y }, node, target: hero, rally: false, score });
    }
    // No attack from here: advance toward the nearest hero (or hold cover).
    if (heroes.length) {
      const nearest = Math.min(...heroes.map((h) => manhattan(node.x, node.y, h.x, h.y)));
      const ideal = unit.rmax > 1 ? 3 : 1;
      let score = -Math.abs(nearest - ideal) * 4.2 + ground - node.cost * 0.15;
      if (unit.cls === 'captain') score -= 2; // the captain lets hounds screen him
      consider({ dest: { x: node.x, y: node.y }, node, target: null, rally: false, score });
    }
  }

  // The Ash Captain rallies instead of attacking when several allies are near
  // and no kill is on the table.
  if (unit.cls === 'captain' && (unit.cd.rally || 0) <= 0) {
    const allies = units.filter((u) => !u.dead && u.side === 'enemy' && u !== unit &&
      manhattan(u.x, u.y, unit.x, unit.y) <= 3);
    const killAvailable = best && best.target && forecast(map, units, unit, best.target, best.dest.x, best.dest.y).dmg >= best.target.hp;
    if (allies.length >= 2 && !killAvailable) {
      const stay = range.get(unit.x + ',' + unit.y);
      consider({ dest: { x: unit.x, y: unit.y }, node: stay, target: null, rally: true, score: 46 + allies.length * 4 });
    }
  }
  return best;
}
