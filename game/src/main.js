// Ember Banner Tactics — game state, campaign flow, initiative turn order,
// combat resolution, animation, mouse/keyboard input and enemy turns.
// Rendering lives in render.js, rules math in board.js, enemy planning in
// ai.js, static content in data.js, staged screenshots in shots.js.

import { COLS, ROWS, CLASSES, BATTLES, HERO_ORDER, HERO_NAMES, UPGRADES, terrainAt, tileChar } from './data.js';
import {
  makeRng, key, manhattan, unitAt, moveRange, pathTo, canAttackFrom,
  attackTiles, forecast, fireballDamage,
} from './board.js';
import { planFor } from './ai.js';
import { draw, W, H, TILE, BOARD_X, BOARD_Y, tileCx, tileCy } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || (Date.now() % 100000);

let nextId = 1;
function makeUnit(cls, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, side, x, y,
    name: side === 'hero' ? HERO_NAMES[cls] : c.name,
    hp: c.hp, maxhp: c.hp, atk: c.atk, def: c.def, move: c.move,
    init: c.init, rmin: c.rmin, rmax: c.rmax, acc: 0,
    level: 1, xp: 0, face: { x: side === 'hero' ? 1 : -1, y: 0 },
    acted: false, dead: false, alpha: 1, flash: 0,
    cd: {}, rally: 0, rallyTurns: 0, shieldWall: false, aimed: false,
    px: tileCx(x), py: tileCy(y),
  };
}

const G = {
  screen: 'title', battleIdx: 0, round: 1, map: BATTLES[0].map,
  heroes: [], units: [], order: [], active: null,
  mode: 'move', hover: null, cursor: { x: 3, y: 4 },
  range: null, attackSet: [], pathPreview: null, pathCost: null,
  forecastInfo: null, aoeTargets: [], infoLines: [], hoverTerrain: null,
  focusUnit: null, log: [], intents: [], floaters: [], projectiles: [],
  banner: null, shake: 0, time: 0, muted: false, buttons: [],
  blast: null, aoeResult: null, shotMode: false,
  actionButtons: [], busy: false, moved: false, bonusMove: 0,
  undoPos: null, rng: makeRng(seed), seed,
  stats: { rounds: 0, kills: 0 },
  victoryLine: '', defeatLine: '', levelUpHero: null, levelUpQueue: [],
  upgradeChoices: [], heroSnapshot: null,
};

// ------------------------------------------------------------------ helpers
function log(msg, color) {
  G.log.push({ msg, color });
  if (G.log.length > 60) G.log.shift();
}
function floater(x, y, msg, color, size = 21) {
  G.floaters.push({ x, y, msg, color, size, life: 1.15 });
}
function banner(msg, color = '#ffd75e') {
  G.banner = { msg, color, life: 1.6 };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (side) => G.units.filter((u) => !u.dead && u.side === side);

function syncPixels(u) { u.px = tileCx(u.x); u.py = tileCy(u.y); }

// ------------------------------------------------------------- battle setup
function newCampaign() {
  G.rng = makeRng(G.seed);
  G.battleIdx = 0;
  G.stats = { rounds: 0, kills: 0 };
  G.heroes = HERO_ORDER.map((cls) => makeUnit(cls, 'hero', 0, 0));
  setupBattle(0);
  G.screen = 'briefing';
}

function setupBattle(idx) {
  const battle = BATTLES[idx];
  G.battleIdx = idx;
  G.map = battle.map;
  G.round = 1;
  G.log = [];
  G.floaters = [];
  G.projectiles = [];
  G.blast = null;
  G.aoeResult = null;
  G.forecastInfo = null;
  G.pathPreview = null;
  battle.heroes.forEach(([cls, x, y]) => {
    const hero = G.heroes.find((h) => h.cls === cls);
    hero.x = x; hero.y = y; hero.dead = false; hero.alpha = 1;
    hero.acted = false; hero.cd = {}; hero.rally = 0; hero.shieldWall = false;
    hero.face = { x: 1, y: 0 };
    syncPixels(hero);
  });
  const enemies = battle.enemies.map(([cls, x, y]) => makeUnit(cls, 'enemy', x, y));
  G.units = [...G.heroes, ...enemies];
  G.heroSnapshot = G.heroes.map((h) => ({ ...h, cd: { ...h.cd }, face: { ...h.face } }));
  log(`⚔ ${battle.title} — ${battle.objective}`, '#ffd75e');
  startRound(true);
}

function startRound(first = false) {
  G.order = G.units.filter((u) => !u.dead)
    .sort((a, b) => b.init - a.init || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
  for (const u of G.units) u.acted = false;
  if (!first) G.stats.rounds++;
  banner(`— Round ${G.round} —`);
  refreshIntents();
  advance();
}

function refreshIntents() {
  if (G.screen !== 'battle' && G.screen !== 'briefing') { G.intents = []; return; }
  G.intents = alive('enemy')
    .filter((u) => !u.acted && u !== G.active)
    .map((u) => ({ unit: u, target: (planFor(G, u) || {}).target || null }))
    .filter((i) => i.target);
}

// ------------------------------------------------------------ turn handling
function advance() {
  if (checkEnd()) return;
  const next = G.order.find((u) => !u.dead && !u.acted);
  if (!next) {
    G.round++;
    startRound();
    return;
  }
  G.active = next;
  G.focusUnit = next;
  if (next.side === 'hero') G.aoeResult = null; // fireball result stays up through enemy turns
  G.moved = false;
  G.bonusMove = 0;
  G.undoPos = null;
  G.forecastInfo = null;
  G.pathPreview = null;
  G.mode = 'move';
  G.cursor = { x: next.x, y: next.y };
  G.hover = { x: next.x, y: next.y };

  // start-of-activation effects: cooldowns, buffs, terrain
  for (const k of Object.keys(next.cd)) if (next.cd[k] > 0) next.cd[k]--;
  if (next.rallyTurns > 0 && --next.rallyTurns === 0) next.rally = 0;
  next.shieldWall = false;
  const ground = terrainAt(G.map, next.x, next.y);
  if (ground.burn && !next.dead) {
    damageUnit(next, ground.burn, 'lava');
    log(`🔥 ${next.name} burns in lava for ${ground.burn}!`, '#ff9a5c');
    floater(next.px, next.py - 40, `-${ground.burn} 🔥`, '#ff9a5c');
  }
  if (ground.heal && next.hp < next.maxhp && !next.dead) {
    const healed = Math.min(ground.heal, next.maxhp - next.hp);
    next.hp += healed;
    log(`✚ ${next.name} recovers ${healed} HP on the fort.`, '#8fd89a');
    floater(next.px, next.py - 40, `+${healed}`, '#7de08a');
  }
  if (next.dead) { next.acted = true; advance(); return; }
  if (checkEnd()) return;

  if (next.side === 'enemy') {
    G.range = null;
    G.attackSet = [];
    G.actionButtons = [];
    G.infoLines = [`${next.name} is acting…`, CLASSES[next.cls].trait];
    if (G.screen === 'battle') runEnemyTurn(next);
  } else {
    computeOverlays();
    updateButtons();
    G.infoLines = [
      `${next.name}'s turn — move, then attack or use an ability.`,
      CLASSES[next.cls].trait,
      'Hover an enemy to preview the forecast.',
    ];
    if (G.screen === 'battle') sfx.turn();
  }
  refreshIntents();
}

function computeOverlays() {
  const u = G.active;
  if (!u || u.side !== 'hero') { G.range = null; G.attackSet = []; return; }
  G.range = G.moved ? null : moveRange(G.map, G.units, u, G.bonusMove);
  const from = (!G.moved && G.hover && G.range && G.range.has(key(G.hover.x, G.hover.y)))
    ? G.hover : { x: u.x, y: u.y };
  G.attackSet = attackTiles(G.map, u, from.x, from.y);
}

function updateButtons() {
  const u = G.active;
  if (!u || u.side !== 'hero' || G.screen !== 'battle' || G.busy) {
    if (G.screen === 'battle' && u && u.side === 'enemy') G.actionButtons = [];
    return;
  }
  const ability = CLASSES[u.cls].ability;
  const cd = u.cd[ability.id] || 0;
  const anyTarget = alive('enemy').some((e) => canAttackFrom(G.map, u, u.x, u.y, e));
  G.actionButtons = [
    { id: 'attack', label: '⚔ Attack', primary: true, disabled: !anyTarget && G.moved },
    {
      id: 'ability',
      label: cd > 0 ? `${ability.name} (${cd})` : `✦ ${ability.name}`,
      disabled: cd > 0 || (ability.id === 'dash' && G.moved),
    },
    { id: 'undo', label: '↩ Undo Move', disabled: !G.moved || !G.undoPos },
    { id: 'wait', label: '⏳ Wait (Space)' },
  ];
}

// ------------------------------------------------------------------ combat
function damageUnit(u, dmg, source) {
  u.hp -= dmg;
  u.flash = 0.85;
  if (u.hp <= 0 && !u.dead) {
    u.dead = true;
    u.hp = 0;
    sfx.death();
    log(`☠ ${u.name} falls${source === 'lava' ? ' to the lava' : ''}!`, u.side === 'hero' ? '#ff8a76' : '#ffd75e');
    if (u.side === 'enemy') G.stats.kills++;
  }
}

async function animateMove(u, node) {
  const path = pathTo(node);
  if (path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    u.face = { x: Math.sign(to.x - from.x) || u.face.x, y: Math.sign(to.y - from.y) };
    const sx = tileCx(from.x), sy = tileCy(from.y);
    const ex = tileCx(to.x), ey = tileCy(to.y);
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const t = Math.min(1, (now - t0) / 105);
        u.px = sx + (ex - sx) * t;
        u.py = sy + (ey - sy) * t - Math.sin(t * Math.PI) * 5;
        if (t < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }
  u.x = node.x; u.y = node.y;
  syncPixels(u);
}

async function animateStrike(att, def) {
  const dist = manhattan(att.x, att.y, def.x, def.y);
  att.face = { x: Math.sign(def.x - att.x) || att.face.x, y: Math.sign(def.y - att.y) };
  if (dist <= 1) {
    sfx.sword();
    const sx = att.px, sy = att.py;
    const tx = sx + (def.px - sx) * 0.42, ty = sy + (def.py - sy) * 0.42;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const t = Math.min(1, (now - t0) / 260);
        const k = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55;
        att.px = sx + (tx - sx) * k;
        att.py = sy + (ty - sy) * k;
        if (t < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
    syncPixels(att);
  } else {
    if (att.cls === 'ranger' || att.cls === 'archer') sfx.bow(); else sfx.magic();
    const proj = {
      x: att.px + 14 * att.face.x, y: att.py - 16,
      tx: def.px, ty: def.py - 8, vx: 0, vy: 0,
      color: att.cls === 'pyro' || att.cls === 'cultist' ? '#ff9a3c' : att.cls === 'cleric' ? '#ffe27a' : '#f0e6cc',
      r: att.cls === 'pyro' || att.cls === 'cultist' ? 5 : 3.4,
    };
    G.projectiles.push(proj);
    const t0 = performance.now();
    const dur = 130 + dist * 75;
    const sx = proj.x, sy = proj.y;
    await new Promise((resolve) => {
      const step = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        proj.x = sx + (proj.tx - sx) * t;
        proj.y = sy + (proj.ty - sy) * t - Math.sin(t * Math.PI) * 16;
        proj.vx = (proj.tx - sx) / (dur / 1000);
        proj.vy = (proj.ty - sy) / (dur / 1000);
        if (t < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
    G.projectiles = G.projectiles.filter((p) => p !== proj);
  }
}

// Resolve one attack (and a possible counter). Returns after animations.
async function resolveAttack(att, def, opts = {}) {
  const f = forecast(G.map, G.units, att, def, att.x, att.y, opts);
  await animateStrike(att, def);
  const roll = G.rng() * 100;
  if (roll < f.hit) {
    const crit = G.rng() * 100 < f.crit;
    const dmg = crit ? Math.round(f.dmg * 1.5) : f.dmg;
    damageUnit(def, dmg, 'attack');
    if (crit) { sfx.crit(); G.shake = 0.7; } else sfx.hit();
    floater(def.px, def.py - 44, crit ? `CRIT -${dmg}!` : `-${dmg}`, crit ? '#ffd75e' : '#fff', crit ? 27 : 22);
    log(`${crit ? '💥 CRIT! ' : '⚔ '}${att.name} hits ${def.name} for ${dmg}` +
      `${f.back ? ' (backstab!)' : ''}${f.flank ? ' (flanking)' : ''} — ${f.hit}% to hit.`,
      att.side === 'hero' ? '#cfe8ff' : '#ffc9b8');
    if (def.dead && att.side === 'hero') gainXp(att, 40);
  } else {
    sfx.miss();
    floater(def.px, def.py - 44, 'MISS', '#b8c4d4', 20);
    const cover = f.mods.find((m) => m.includes('cover') || m.includes('evade'));
    log(`💨 ${att.name} misses ${def.name} (${f.hit}% to hit)` +
      `${cover ? ` — ${cover.replace(/^-\d+ hit: /, '')} saved them` : ' — the shot goes wide'}.`,
      '#c6bde4');
  }
  await wait(240);
  // counterattack
  if (!def.dead && !att.dead && canAttackFrom(G.map, def, def.x, def.y, att)) {
    log(`↩ ${def.name} counterattacks!`, '#ff9db4');
    const cf = forecast(G.map, G.units, def, att, def.x, def.y, { noCounter: true });
    await animateStrike(def, att);
    if (G.rng() * 100 < cf.hit) {
      damageUnit(att, cf.dmg, 'counter');
      sfx.hit();
      floater(att.px, att.py - 44, `-${cf.dmg}`, '#ffb8a8', 20);
      log(`↩ Counter hits ${att.name} for ${cf.dmg} (${cf.hit}% to hit).`, '#ffc9b8');
      if (att.dead && def.side === 'hero') gainXp(def, 40);
    } else {
      sfx.miss();
      floater(att.px, att.py - 44, 'MISS', '#b8c4d4', 18);
      log(`↩ Counter misses ${att.name} (${cf.hit}% to hit).`, '#c6bde4');
    }
    await wait(200);
  }
}

function gainXp(hero, amount) {
  hero.xp += amount;
  floater(hero.px, hero.py - 62, `+${amount} XP`, '#9fd8ff', 16);
}

async function castFireball(pyro, cx, cy) {
  pyro.face = { x: Math.sign(cx - pyro.x) || pyro.face.x, y: Math.sign(cy - pyro.y) };
  sfx.fireball();
  const proj = {
    x: pyro.px + 14, y: pyro.py - 30, tx: tileCx(cx), ty: tileCy(cy),
    vx: 0, vy: 0, color: '#ff7a2a', r: 8,
  };
  G.projectiles.push(proj);
  const sx = proj.x, sy = proj.y, t0 = performance.now();
  await new Promise((resolve) => {
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 420);
      proj.x = sx + (proj.tx - sx) * t;
      proj.y = sy + (proj.ty - sy) * t - Math.sin(t * Math.PI) * 70;
      proj.vx = (proj.tx - sx) / 0.42;
      proj.vy = (proj.ty - sy) / 0.42;
      if (t < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
  G.projectiles = G.projectiles.filter((p) => p !== proj);
  applyFireball(pyro, cx, cy);
  await wait(320);
}

// The fireball's landing resolution — the one real code path for its damage,
// shared by live play (after the projectile lands) and the staged screenshot.
// Applies damage, spawns the blast effect + damage floaters, writes the log
// and records the result summary the side panel displays.
function applyFireball(pyro, cx, cy) {
  G.shake = 1;
  G.blast = { x: cx, y: cy, age: 0 };
  log(`🔥 ${pyro.name}'s fireball erupts!`, '#ffb03a');
  const caught = G.units
    .filter((u) => !u.dead && Math.abs(u.x - cx) <= 1 && Math.abs(u.y - cy) <= 1)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const hits = [];
  caught.forEach((u, i) => {
    const before = u.hp;
    const dmg = fireballDamage(u);
    damageUnit(u, dmg, 'fireball');
    // stagger the damage numbers so a packed cluster stays readable
    floater(u.px + (i % 2 ? 20 : -20), u.py - 50, `-${dmg} 🔥`, '#ffb03a', 23);
    log(`🔥 ${u.name} is scorched for ${dmg}.`, u.side === 'hero' ? '#ff8a76' : '#ffd9a8');
    if (u.dead && u.side === 'enemy') gainXp(pyro, 40);
    hits.push({ unit: u, dmg, before, after: u.hp, killed: u.dead });
  });
  const foes = hits.filter((h) => h.unit.side === 'enemy');
  const total = foes.reduce((sum, h) => sum + h.dmg, 0);
  log(`🔥 Fireball hit ${foes.length} ${foes.length === 1 ? 'enemy' : 'enemies'} for ${total} total damage.`, '#ffb03a');
  G.aoeResult = { cx, cy, hits, foes: foes.length, total };
  return G.aoeResult;
}

async function endActivation() {
  const u = G.active;
  if (u) u.acted = true;
  G.forecastInfo = null;
  G.pathPreview = null;
  G.mode = 'move';
  if (checkEnd()) return;
  await wait(160);
  advance();
}

// ---------------------------------------------------------------- enemy AI
async function runEnemyTurn(u) {
  G.busy = true;
  updateButtons();
  await wait(420);
  if (G.screen !== 'battle' || u.dead) { G.busy = false; return; }
  const plan = planFor(G, u);
  if (plan && plan.rally) {
    sfx.rally();
    banner('★ The Ash Captain rallies his cult! ★', '#ff8a76');
    u.cd.rally = 3;
    let buffed = 0;
    for (const ally of alive('enemy')) {
      if (ally !== u && manhattan(ally.x, ally.y, u.x, u.y) <= 3) {
        ally.rally = 3; ally.rallyTurns = 2; buffed++;
        floater(ally.px, ally.py - 46, '▲ ATK+3', '#ffd75e', 17);
      }
    }
    log(`★ Ash Captain rallies ${buffed} cultists: +3 attack!`, '#ff8a76');
    await wait(650);
  } else if (plan) {
    if (plan.dest.x !== u.x || plan.dest.y !== u.y) await animateMove(u, plan.node);
    if (plan.target && !plan.target.dead && canAttackFrom(G.map, u, u.x, u.y, plan.target)) {
      const f = forecast(G.map, G.units, u, plan.target, u.x, u.y);
      log(`👁 ${u.name} targets ${plan.target.name} — ${f.hit}% for ${f.dmg}.`, '#ffc9b8');
      await resolveAttack(u, plan.target);
    } else if (plan.target) {
      log(`${u.name} advances toward ${plan.target.name}.`, '#c6bde4');
    } else {
      log(`${u.name} repositions.`, '#c6bde4');
    }
  }
  G.busy = false;
  await endActivation();
}

// ------------------------------------------------------------- end of battle
function checkEnd() {
  if (G.screen !== 'battle') return false;
  const battle = BATTLES[G.battleIdx];
  const heroesAlive = alive('hero').length;
  const enemiesAlive = alive('enemy').length;
  let won = false;
  if (battle.kind === 'rout' && enemiesAlive === 0) won = true;
  if (battle.kind === 'boss' && !G.units.some((u) => u.cls === 'captain' && !u.dead)) won = true;
  if (battle.kind === 'seize' && G.active && G.active.side === 'hero' && G.active.acted &&
      tileChar(G.map, G.active.x, G.active.y) === 'B') won = true;
  if (won) { onVictory(); return true; }
  if (heroesAlive === 0) {
    G.screen = 'defeat';
    G.defeatLine = `The company fell at ${battle.title.split('· ')[1]} in round ${G.round}.`;
    sfx.defeat();
    return true;
  }
  return false;
}

function onVictory() {
  const battle = BATTLES[G.battleIdx];
  G.screen = 'victory';
  sfx.victory();
  for (const h of G.heroes) {
    if (!h.dead) gainXp(h, 60);
    h.hp = h.dead ? Math.ceil(h.maxhp / 2) : Math.min(h.maxhp, h.hp + Math.ceil(h.maxhp * 0.4));
    h.dead = false; h.alpha = 1; h.rally = 0; h.shieldWall = false;
  }
  G.victoryLine = battle.kind === 'seize'
    ? 'The banner is planted on the stone once more. The company rests (+40% HP) and grows stronger.'
    : battle.kind === 'boss'
      ? 'The Ash Captain has fallen! The company rests (+40% HP) and grows stronger.'
      : 'The ford is ours. The company rests (+40% HP) and grows stronger.';
  G.levelUpQueue = G.heroes.filter((h) => h.xp >= 100);
  nextLevelUp();
}

function nextLevelUp() {
  G.levelUpHero = G.levelUpQueue.shift() || null;
  if (!G.levelUpHero) { G.upgradeChoices = []; return; }
  const hero = G.levelUpHero;
  hero.level++;
  hero.xp -= 100;
  sfx.levelup();
  const pool = [...UPGRADES];
  G.upgradeChoices = [];
  for (let i = 0; i < 3; i++) {
    const idx = Math.floor(G.rng() * pool.length);
    G.upgradeChoices.push(pool.splice(idx, 1)[0]);
  }
}

function chooseUpgrade(i) {
  const hero = G.levelUpHero;
  const up = G.upgradeChoices[i];
  if (!hero || !up) return;
  up.apply(hero);
  log(`⬆ ${hero.name} is now level ${hero.level}: ${up.name}.`, '#9fd8ff');
  if (hero.xp >= 100) G.levelUpQueue.push(hero);
  nextLevelUp();
}

// ------------------------------------------------------------ player actions
function bestAttackTile(u, target) {
  if (canAttackFrom(G.map, u, u.x, u.y, target)) return { x: u.x, y: u.y, node: null };
  if (G.moved || !G.range) return null;
  let best = null;
  for (const node of G.range.values()) {
    if (!canAttackFrom(G.map, u, node.x, node.y, target)) continue;
    if (!best || node.cost < best.node.cost) best = { x: node.x, y: node.y, node };
  }
  return best;
}

function refreshForecast() {
  G.forecastInfo = null;
  const u = G.active;
  if (!u || u.side !== 'hero' || G.busy || G.screen !== 'battle') return;
  if (G.mode === 'aoe') { refreshAoe(); return; }
  if (!G.hover) return;
  const target = unitAt(G.units, G.hover.x, G.hover.y);
  if (!target || target.side !== 'enemy') return;
  const spot = bestAttackTile(u, target);
  if (!spot) {
    G.infoLines = [
      `${target.name} is out of reach this turn.`,
      CLASSES[target.cls].trait,
      `HP ${target.hp}/${target.maxhp} · ATK ${target.atk} · DEF ${target.def} · Move ${target.move}`,
    ];
    return;
  }
  const f = forecast(G.map, G.units, u, target, spot.x, spot.y, { aimed: u.aimed });
  if (spot.node) f.mods.unshift('after moving to the marked tile');
  G.forecastInfo = { att: u, def: target, f, spot };
  if (spot.node) {
    G.pathPreview = pathTo(spot.node);
    G.pathCost = spot.node.cost;
  }
}

function refreshAoe() {
  G.aoeTargets = [];
  if (!G.hover) return;
  for (const u of G.units) {
    if (u.dead || Math.abs(u.x - G.hover.x) > 1 || Math.abs(u.y - G.hover.y) > 1) continue;
    G.aoeTargets.push({ unit: u, dmg: fireballDamage(u) });
  }
  G.aoeTargets.sort((a, b) => (a.unit.side === b.unit.side ? 0 : a.unit.side === 'enemy' ? -1 : 1));
}

async function playerMove(node) {
  const u = G.active;
  G.busy = true;
  G.undoPos = { x: u.x, y: u.y };
  G.forecastInfo = null;
  G.pathPreview = null;
  await animateMove(u, node);
  G.moved = true;
  G.busy = false;
  computeOverlays();
  updateButtons();
  refreshIntents();
  const ground = terrainAt(G.map, u.x, u.y);
  G.infoLines = [
    `${u.name} stands on ${ground.name.toLowerCase()}.`,
    ground.blurb,
    'Now attack, use an ability, or Wait. Undo is available.',
  ];
}

async function playerAttack(target) {
  const u = G.active;
  const spot = G.forecastInfo && G.forecastInfo.def === target ? G.forecastInfo.spot : bestAttackTile(u, target);
  if (!spot) { sfx.error(); return; }
  G.busy = true;
  G.forecastInfo = null;
  G.pathPreview = null;
  updateButtons();
  if (spot.node) {
    G.undoPos = { x: u.x, y: u.y };
    await animateMove(u, spot.node);
    G.moved = true;
  }
  const aimed = u.aimed;
  u.aimed = false;
  await resolveAttack(u, target, { aimed });
  G.busy = false;
  await endActivation();
}

async function useAbility() {
  const u = G.active;
  if (!u || u.side !== 'hero' || G.busy) return;
  const ability = CLASSES[u.cls].ability;
  if ((u.cd[ability.id] || 0) > 0) { sfx.error(); return; }
  if (ability.id === 'shieldwall') {
    u.cd.shieldwall = ability.cd;
    u.shieldWall = true;
    sfx.rally();
    floater(u.px, u.py - 46, '⛨ DEF+4', '#bcd8ff', 19);
    log(`⛨ ${u.name} raises a Shield Wall (+4 defense, guard aura active).`, '#bcd8ff');
    await endActivation();
  } else if (ability.id === 'aimed') {
    u.cd.aimed = ability.cd;
    u.aimed = true;
    sfx.select();
    floater(u.px, u.py - 46, '◎ AIMED', '#e8f2c8', 18);
    log(`◎ ${u.name} takes careful aim: next shot +25 hit, +4 damage.`, '#e8f2c8');
    G.mode = 'target';
    refreshForecast();
    updateButtons();
  } else if (ability.id === 'fireball') {
    G.mode = 'aoe';
    G.aoeResult = null;
    G.forecastInfo = null;
    G.infoLines = ['Fireball: click a tile within range 2-4 to scorch a 3×3 area.', 'It cannot miss — but it burns friends too!'];
    refreshAoe();
    updateButtons();
  } else if (ability.id === 'heal') {
    G.mode = 'heal';
    G.forecastInfo = null;
    G.infoLines = ['Mend: click an ally within range 1-2 to heal 13 HP.'];
    updateButtons();
  } else if (ability.id === 'dash') {
    if (G.moved) { sfx.error(); return; }
    u.cd.dash = ability.cd;
    G.bonusMove += 3;
    sfx.move();
    floater(u.px, u.py - 46, '💨 DASH +3', '#c9a7ff', 18);
    log(`💨 ${u.name} dashes: +3 movement this turn.`, '#c9a7ff');
    computeOverlays();
    updateButtons();
  }
}

async function clickTile(tx, ty) {
  if (G.screen !== 'battle' || G.busy) return;
  const u = G.active;
  if (!u || u.side !== 'hero') return;
  G.hover = { x: tx, y: ty };
  const clicked = unitAt(G.units, tx, ty);

  if (G.mode === 'aoe') {
    const d = manhattan(u.x, u.y, tx, ty);
    if (d < 2 || d > 4) { sfx.error(); log('🔥 Fireball range is 2-4 tiles.', '#ff9a5c'); return; }
    G.busy = true;
    u.cd.fireball = CLASSES.pyro.ability.cd;
    G.mode = 'move';
    await castFireball(u, tx, ty);
    G.busy = false;
    await endActivation();
    return;
  }
  if (G.mode === 'heal') {
    if (clicked && clicked.side === 'hero' && manhattan(u.x, u.y, tx, ty) <= 2) {
      G.busy = true;
      u.cd.heal = CLASSES.cleric.ability.cd;
      G.mode = 'move';
      const healed = Math.min(13, clicked.maxhp - clicked.hp);
      clicked.hp += healed;
      sfx.heal();
      floater(clicked.px, clicked.py - 46, `+${healed} ✚`, '#7de08a', 22);
      log(`✚ ${u.name} mends ${clicked.name} for ${healed} HP.`, '#8fd89a');
      gainXp(u, 15);
      await wait(320);
      G.busy = false;
      await endActivation();
    } else sfx.error();
    return;
  }

  if (clicked && clicked.side === 'enemy') {
    G.focusUnit = clicked;
    refreshForecast();
    if (G.forecastInfo && G.forecastInfo.def === clicked) {
      await playerAttack(clicked);
    } else {
      sfx.select();
    }
    return;
  }
  if (clicked && clicked !== u) {
    G.focusUnit = clicked;
    G.infoLines = [CLASSES[clicked.cls].trait,
      `HP ${clicked.hp}/${clicked.maxhp} · ATK ${clicked.atk} · DEF ${clicked.def} · Move ${clicked.move} · Init ${clicked.init}`];
    sfx.select();
    return;
  }
  if (!G.moved && G.range && G.range.has(key(tx, ty)) && !(tx === u.x && ty === u.y)) {
    await playerMove(G.range.get(key(tx, ty)));
    return;
  }
  G.focusUnit = u;
  G.forecastInfo = null;
  computeOverlays();
}

function handleButton(id) {
  if (id === 'mute') {
    G.muted = !G.muted;
    setMuted(G.muted);
    return;
  }
  if (G.screen === 'title' && id === 'start') { sfx.select(); newCampaign(); return; }
  if (G.screen === 'briefing' && id === 'begin') {
    G.screen = 'battle';
    sfx.turn();
    log(`⚔ ${BATTLES[G.battleIdx].objective}.`, '#ffd75e');
    advance(); // begin the first activation properly
    return;
  }
  if (G.screen === 'victory') {
    if (id.startsWith('upgrade')) { chooseUpgrade(Number(id.slice(7))); return; }
    if (id === 'continue') {
      if (G.battleIdx >= BATTLES.length - 1) {
        G.screen = 'campaignVictory';
        sfx.victory();
      } else {
        setupBattle(G.battleIdx + 1);
        G.screen = 'briefing';
      }
      return;
    }
  }
  if (G.screen === 'defeat') {
    if (id === 'retry') {
      G.heroes = G.heroSnapshot.map((h) => ({ ...h, cd: { ...h.cd }, face: { ...h.face } }));
      setupBattle(G.battleIdx);
      G.screen = 'briefing';
      return;
    }
    if (id === 'restart') { newCampaign(); return; }
  }
  if (G.screen === 'campaignVictory' && id === 'restart') { newCampaign(); return; }
  if (G.screen !== 'battle' || G.busy) return;
  const u = G.active;
  if (!u || u.side !== 'hero') return;
  if (id === 'wait') { log(`⏳ ${u.name} waits.`, '#c6bde4'); endActivation(); }
  else if (id === 'attack') {
    G.mode = 'target';
    G.infoLines = ['Choose a target in the red tiles.', 'Hover for the forecast, click to strike.'];
    sfx.select();
  } else if (id === 'ability') useAbility();
  else if (id === 'undo' && G.moved && G.undoPos) {
    u.x = G.undoPos.x; u.y = G.undoPos.y;
    syncPixels(u);
    G.moved = false;
    G.undoPos = null;
    sfx.move();
    computeOverlays();
    updateButtons();
    refreshIntents();
  }
}

// -------------------------------------------------------------------- input
function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (W / rect.width),
    y: (evt.clientY - rect.top) * (H / rect.height),
  };
}
function tileAtPos(px, py) {
  const tx = Math.floor((px - BOARD_X) / TILE);
  const ty = Math.floor((py - BOARD_Y) / TILE);
  return tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS ? { x: tx, y: ty } : null;
}

canvas.addEventListener('mousemove', (evt) => {
  const pos = canvasPos(evt);
  const tile = tileAtPos(pos.x, pos.y);
  if (!tile) return;
  if (G.hover && G.hover.x === tile.x && G.hover.y === tile.y) return;
  G.hover = tile;
  G.cursor = tile;
  G.hoverTerrain = terrainAt(G.map, tile.x, tile.y);
  const u = G.active;
  if (G.screen === 'battle' && u && u.side === 'hero' && !G.busy) {
    if (!G.moved && G.range && G.range.has(key(tile.x, tile.y)) && G.mode !== 'aoe') {
      const node = G.range.get(key(tile.x, tile.y));
      G.pathPreview = pathTo(node);
      G.pathCost = node.cost;
    } else if (G.mode !== 'aoe') {
      G.pathPreview = null;
      G.pathCost = null;
    }
    computeOverlays();
    refreshForecast();
    const hovered = unitAt(G.units, tile.x, tile.y);
    G.focusUnit = hovered || u;
  }
});

canvas.addEventListener('click', (evt) => {
  const pos = canvasPos(evt);
  for (const b of G.buttons) {
    if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }
  const tile = tileAtPos(pos.x, pos.y);
  if (tile) clickTile(tile.x, tile.y);
});

window.addEventListener('keydown', (evt) => {
  const k = evt.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) evt.preventDefault();
  if (G.screen === 'title' && (k === 'enter' || k === ' ')) { handleButton('start'); return; }
  if (G.screen === 'briefing' && k === 'enter') { handleButton('begin'); return; }
  if (G.screen === 'victory' && ['1', '2', '3'].includes(k)) { chooseUpgrade(Number(k) - 1); return; }
  if (G.screen !== 'battle') return;
  const move = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[k];
  if (move) {
    G.cursor = {
      x: Math.max(0, Math.min(COLS - 1, G.cursor.x + move[0])),
      y: Math.max(0, Math.min(ROWS - 1, G.cursor.y + move[1])),
    };
    G.hover = { ...G.cursor };
    G.hoverTerrain = terrainAt(G.map, G.hover.x, G.hover.y);
    const u = G.active;
    if (u && u.side === 'hero' && !G.busy) {
      if (!G.moved && G.range && G.range.has(key(G.hover.x, G.hover.y))) {
        const node = G.range.get(key(G.hover.x, G.hover.y));
        G.pathPreview = pathTo(node);
        G.pathCost = node.cost;
      } else { G.pathPreview = null; G.pathCost = null; }
      computeOverlays();
      refreshForecast();
      G.focusUnit = unitAt(G.units, G.hover.x, G.hover.y) || u;
    }
    return;
  }
  if (k === 'enter') clickTile(G.cursor.x, G.cursor.y);
  else if (k === 'escape') {
    G.mode = 'move';
    G.forecastInfo = null;
    G.focusUnit = G.active;
    computeOverlays();
    updateButtons();
  } else if (k === ' ') handleButton('wait');
  else if (k === 'q') handleButton('ability');
  else if (k === 'e') handleButton('attack');
  else if (k === 'tab') {
    const ready = alive('hero').filter((h) => !h.acted);
    if (ready.length) {
      const idx = ready.indexOf(G.focusUnit);
      const next = ready[(idx + 1) % ready.length];
      G.focusUnit = next;
      G.cursor = { x: next.x, y: next.y };
      G.hover = { ...G.cursor };
      sfx.select();
    }
  }
});

// --------------------------------------------------------------------- loop
let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  // Staged screenshots freeze time, floaters and effects on one exact frame.
  if (!G.shotMode) {
    G.time += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.2);
    if (G.banner && G.banner.life > 0) G.banner.life -= dt;
    if (G.blast) {
      G.blast.age += dt;
      if (G.blast.age > 1.05) G.blast = null;
    }
    for (const u of G.units) {
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 2.4);
      if (u.dead && u.alpha > 0) u.alpha = Math.max(0, u.alpha - dt * 1.8);
    }
    for (const f of G.floaters) { f.y -= dt * 34; f.life -= dt * 0.85; }
    G.floaters = G.floaters.filter((f) => f.life > 0);
  }
  draw(ctx, G);
  requestAnimationFrame(frame);
}

// --------------------------------------------------------------------- boot
const shot = params.get('shot');
if (shot) {
  G.shotMode = true;
  G.time = 1.25; // one deterministic frozen frame for every screenshot
  setupShot(G, shot, {
    makeUnit, setupBattle, newCampaign, computeOverlays, updateButtons,
    refreshForecast, refreshAoe, refreshIntents, log, banner, syncPixels,
    bestAttackTile, pathTo, forecast, applyFireball,
  });
} else {
  // Pre-stage battle 1 behind the title so the first frame is never blank.
  G.heroes = HERO_ORDER.map((cls) => makeUnit(cls, 'hero', 0, 0));
  setupBattle(0);
  G.screen = 'title';
}
window.__emberBanner = G; // handy for debugging in devtools
draw(ctx, G);
requestAnimationFrame(frame);
