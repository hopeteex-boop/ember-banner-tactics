// Ember Banner Tactics — deterministic staged states for screenshots
// (?shot=cover|aoe|boss|victory&seed=7). Each setup arranges a real mid-battle
// position through the same state the game itself uses — same renderer, same
// forecast math, same overlays — so the screenshots show genuine gameplay.

import { HERO_ORDER, UPGRADES } from './data.js';
import { makeRng, key } from './board.js';

function freshCompany(G, api) {
  G.rng = makeRng(G.seed);
  G.stats = { rounds: 0, kills: 0 };
  G.heroes = HERO_ORDER.map((cls) => api.makeUnit(cls, 'hero', 0, 0));
  G.screen = 'briefing'; // staging only; no enemy turn runs while we arrange
}

function place(api, unit, x, y, hp) {
  unit.x = x; unit.y = y;
  if (hp != null) unit.hp = hp;
  unit.dead = false; unit.alpha = 1; unit.acted = false;
  api.syncPixels(unit);
}
const hero = (G, cls) => G.heroes.find((h) => h.cls === cls);
const foes = (G, cls) => G.units.filter((u) => u.side === 'enemy' && u.cls === cls);

// Campaign-consistent hero levels: battle 1 = Lv1, battle 2 = Lv2, battle 3
// = Lv3, with a little XP banked toward the next level.
function setLevels(G, level, xpBase) {
  G.heroes.forEach((h, i) => { h.level = level; h.xp = xpBase + i * 5; });
}

function setOrder(G, active, actedUnits) {
  G.order = G.units.filter((u) => !u.dead)
    .sort((a, b) => b.init - a.init || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
  for (const u of G.units) u.acted = actedUnits.includes(u);
  G.active = active;
  G.focusUnit = active;
  G.moved = false;
  G.bonusMove = 0;
  G.busy = false;
  G.banner = null;
  G.floaters = [];
  G.shake = 0;
}

export function setupShot(G, shot, api) {
  freshCompany(G, api);

  if (shot === 'cover') {
    // Battle 1, round 3: Wren the Ranger on the hill is about to step to the
    // bridge and shoot the brute — move range, attack range, path with cost,
    // forecast, turn order and objective all on screen at once.
    api.setupBattle(0);
    G.round = 3;
    setLevels(G, 1, 15);
    place(api, hero(G, 'knight'), 6, 5, 29);
    place(api, hero(G, 'ranger'), 4, 2, 25);
    place(api, hero(G, 'pyro'), 4, 5, 23);
    place(api, hero(G, 'cleric'), 5, 5, 21);
    place(api, hero(G, 'rogue'), 6, 6, 19);
    const [bruteA, bruteB] = foes(G, 'brute');
    const [houndA, houndB] = foes(G, 'hound');
    place(api, bruteA, 8, 4, 24);
    place(api, bruteB, 9, 6, 32);
    place(api, houndA, 8, 5, 11);
    place(api, houndB, 8, 2, 17);
    place(api, foes(G, 'archer')[0], 10, 1, 21);
    place(api, foes(G, 'cultist')[0], 10, 5, 16);
    const ranger = hero(G, 'ranger');
    setOrder(G, ranger, [houndA, houndB, hero(G, 'rogue')]);
    G.screen = 'battle';
    G.mode = 'move';
    G.hover = { x: 6, y: 4 }; // bridge tile she will shoot from
    G.cursor = { x: 6, y: 4 };
    api.computeOverlays();
    const node = G.range.get(key(6, 4));
    G.pathPreview = api.pathTo(node);
    G.pathCost = node.cost;
    const f = api.forecast(G.map, G.units, ranger, bruteA, 6, 4);
    f.mods.unshift('after moving to the marked tile');
    G.forecastInfo = { att: ranger, def: bruteA, f, spot: { x: 6, y: 4, node } };
    G.log = [
      { msg: '🐺 Ash Hound bites Ser Brannock for 5 — guard aura blunted it.', color: '#ffc9b8' },
      { msg: '💨 Cult Archer misses Wren (65% to hit) — forest cover saved them.', color: '#c6bde4' },
      { msg: '🔥 Sable scorches Ash Cultist for 9.', color: '#ffd9a8' },
      { msg: "◎ Wren's turn — the brute holds the bridge.", color: '#cfe8ff' },
    ];
    api.updateButtons();
    api.refreshIntents();
    return;
  }

  if (shot === 'aoe') {
    // Battle 2, round 4: Sable's fireball has just LANDED on the cultist
    // cluster packed beside the Banner Stone — explosion, damage numbers,
    // result panel and log all come from the real resolution code path.
    api.setupBattle(1);
    G.round = 4;
    setLevels(G, 2, 30);
    place(api, hero(G, 'knight'), 6, 3, 31);
    place(api, hero(G, 'ranger'), 2, 3, 22);
    place(api, hero(G, 'pyro'), 5, 4, 20);
    place(api, hero(G, 'cleric'), 4, 5, 27);
    place(api, hero(G, 'rogue'), 5, 6, 24);
    const [bruteA, bruteB] = foes(G, 'brute');
    const [cultA, cultB] = foes(G, 'cultist');
    const [houndA, houndB] = foes(G, 'hound');
    place(api, bruteA, 7, 4, 26);
    place(api, bruteB, 7, 3, 32);
    place(api, houndA, 8, 4, 13);
    place(api, cultA, 8, 5, 15);
    place(api, foes(G, 'archer')[0], 10, 2, 18);
    place(api, cultB, 10, 3, 21);
    place(api, houndB, 7, 7, 17);
    const pyro = hero(G, 'pyro');
    setOrder(G, pyro, [houndA, houndB, hero(G, 'rogue'), hero(G, 'ranger')]);
    G.screen = 'battle';
    G.mode = 'aoe';
    G.hover = { x: 8, y: 4 };
    G.cursor = { x: 8, y: 4 };
    G.log = [
      { msg: '⚔ Ser Brannock hits Ash Brute for 7 — flanking ally helped.', color: '#cfe8ff' },
      { msg: '🐺 Ash Hound bites Pip for 8.', color: '#ffc9b8' },
    ];
    // the real landing resolution: damage, blast, floaters, log, result panel
    pyro.cd.fireball = 3;
    api.applyFireball(pyro, 8, 4);
    G.blast.age = 0.34; // freeze the explosion mid-bloom
    G.shake = 0;
    for (const u of G.units) u.flash = 0; // figures readable, not white-flashed
    for (const f of G.floaters) f.life = 1;
    G.intents = []; // the blast is the story this frame
    api.computeOverlays();
    api.updateButtons();
    return;
  }

  if (shot === 'boss') {
    // Battle 3, round 5: the Knight stands toe-to-toe with the Ash Captain at
    // the gate — forecast and labelled boss bar target the Captain himself,
    // his rallied hounds and brute closing in over the lava channels.
    api.setupBattle(2);
    G.round = 5;
    setLevels(G, 3, 45);
    place(api, hero(G, 'knight'), 8, 4, 28);
    place(api, hero(G, 'cleric'), 7, 4, 19);
    place(api, hero(G, 'ranger'), 4, 3, 25);
    place(api, hero(G, 'pyro'), 4, 5, 18);
    place(api, hero(G, 'rogue'), 7, 5, 22);
    const captain = foes(G, 'captain')[0];
    const brute = foes(G, 'brute')[0];
    const [houndA, houndB] = foes(G, 'hound');
    const [cultA, cultB] = foes(G, 'cultist');
    place(api, captain, 9, 4, 44);
    place(api, brute, 9, 5, 26);
    place(api, houndA, 8, 3, 17);
    place(api, houndB, 8, 5, 12);
    place(api, cultA, 10, 2, 21);
    place(api, foes(G, 'archer')[0], 10, 6, 21);
    place(api, cultB, 10, 4, 14);
    for (const u of [brute, houndA, houndB]) { u.rally = 3; u.rallyTurns = 2; }
    const knight = hero(G, 'knight');
    setOrder(G, knight, [houndA, houndB, hero(G, 'rogue'), hero(G, 'ranger')]);
    G.screen = 'battle';
    G.mode = 'move';
    G.hover = { x: 9, y: 4 }; // the Ash Captain himself
    G.cursor = { x: 9, y: 4 };
    api.computeOverlays();
    api.refreshForecast();
    G.log = [
      { msg: '★ Ash Captain rallies 3 cultists: +3 attack!', color: '#ff8a76' },
      { msg: '🐺 Ash Hound bites Mother Ilya for 4 — Knight guard aura -3.', color: '#ffc9b8' },
      { msg: '✚ Mother Ilya mends Ser Brannock for 11 HP.', color: '#8fd89a' },
      { msg: '🛡 Ser Brannock faces the Ash Captain at the gate!', color: '#cfe8ff' },
    ];
    api.updateButtons();
    api.refreshIntents();
    return;
  }

  // victory: battle 1 won, Wren levels up and picks one of three upgrades,
  // with the campaign path showing progress toward the keep.
  api.setupBattle(0);
  G.round = 6;
  place(api, hero(G, 'knight'), 7, 4, 26);
  place(api, hero(G, 'ranger'), 6, 3, 22);
  place(api, hero(G, 'pyro'), 6, 5, 20);
  place(api, hero(G, 'cleric'), 5, 4, 24);
  place(api, hero(G, 'rogue'), 8, 5, 17);
  for (const u of G.units) {
    if (u.side === 'enemy') { u.dead = true; u.hp = 0; u.alpha = 0; }
  }
  setLevels(G, 1, 55); // battle 1 just won: the company is levelling to 2
  const ranger = hero(G, 'ranger');
  ranger.level = 2;
  ranger.xp = 15;
  setOrder(G, ranger, []);
  G.stats = { rounds: 6, kills: 6 };
  G.screen = 'victory';
  G.victoryLine = 'The ford is ours. The company rests (+40% HP) and grows stronger.';
  G.levelUpHero = ranger;
  G.levelUpQueue = [hero(G, 'knight'), hero(G, 'pyro')];
  G.upgradeChoices = [UPGRADES[0], UPGRADES[3], UPGRADES[4]];
  G.log = [
    { msg: '☠ Ash Brute falls!', color: '#ffd75e' },
    { msg: '🏆 Victory at Ashen Ford in 6 rounds!', color: '#ffd75e' },
  ];
  api.updateButtons();
}
