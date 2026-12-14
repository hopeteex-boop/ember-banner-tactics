// Ember Banner Tactics — all canvas rendering: terrain, unit silhouettes,
// move/attack overlays, turn-order bar, side panel with forecast and combat
// log, and the title / briefing / victory / defeat screens. Pure drawing:
// game state lives in main.js, this file only reads it (and records button
// rectangles into G.buttons so input handling can hit-test them).

import { COLS, ROWS, CLASSES, BATTLES, tileChar, terrainAt } from './data.js';
import { key } from './board.js';

export const W = 1280, H = 720, TILE = 64;
export const BOARD_X = 16, BOARD_Y = 78;
export const PANEL_X = 800, PANEL_W = 464;
export const tileCx = (x) => BOARD_X + x * TILE + TILE / 2;
export const tileCy = (y) => BOARD_Y + y * TILE + TILE / 2;

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

// Deterministic per-tile hash for decoration (grass tufts, stones, embers).
function hash(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  n = (n ^ (n >> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 600, font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, size, color, lineH = size + 5, weight = 500) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 'left', weight);
      line = word; yy += lineH;
    } else line = test;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', weight);
  return yy + lineH;
}

// ---------------------------------------------------------------- terrain
const GROUND = {
  '.': ['#7d9b52', '#74934c'], r: ['#b09a6b', '#a8915f'], F: ['#5d8148', '#557a42'],
  H: ['#8aa35c', '#809a54'], '~': ['#3d7ea6', '#357293'], '=': ['#9a7648', '#8f6d42'],
  '#': ['#6e6a63', '#645f58'], R: ['#8b8a72', '#807f68'], T: ['#97a05e', '#8c9557'],
  L: ['#c1441e', '#b03c1a'], B: ['#97a05e', '#8c9557'], b: ['#7a6a55', '#70604d'],
  g: ['#8f8a7d', '#847f71'],
};

function drawTile(ctx, G, x, y) {
  const ch = tileChar(G.map, x, y);
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const [c1, c2] = GROUND[ch] || GROUND['.'];
  ctx.fillStyle = (x + y) % 2 ? c1 : c2;
  ctx.fillRect(px, py, TILE, TILE);
  const h1 = hash(x, y, 1), h2 = hash(x, y, 2), h3 = hash(x, y, 3);

  if (ch === '.' || ch === 'F' || ch === 'H' || ch === 'T' || ch === 'B') {
    ctx.strokeStyle = 'rgba(46,74,32,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 8 + hash(x, y, 10 + i) * 46, gy = py + 14 + hash(x, y, 20 + i) * 42;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 8);
      ctx.stroke();
    }
  }
  if (ch === 'r' || ch === 'g') {
    ctx.fillStyle = 'rgba(90,72,44,0.35)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + hash(x, y, 30 + i) * 44, py + 10 + hash(x, y, 40 + i) * 44, 5, 3, h1 * 3, 0, 7);
      ctx.fill();
    }
    if (ch === 'g') {
      // Ember Keep gate flagstones: bevelled slabs, cracks, ember specks,
      // red war-banners and stone gate posts where the gate row begins/ends
      ctx.fillStyle = 'rgba(255,240,210,0.16)';
      ctx.fillRect(px + 3, py + 3, TILE - 6, 5);
      ctx.strokeStyle = 'rgba(52,48,40,0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.beginPath();
      ctx.moveTo(px + 3, py + 32); ctx.lineTo(px + 61, py + 32);
      ctx.moveTo(px + 32, py + 3); ctx.lineTo(px + 32, py + 32);
      ctx.moveTo(px + 18, py + 32); ctx.lineTo(px + 18, py + 61);
      ctx.moveTo(px + 47, py + 32); ctx.lineTo(px + 47, py + 61);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(40,36,30,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const crx = px + 12 + h2 * 36, cry = py + 10 + h3 * 40;
      ctx.moveTo(crx, cry); ctx.lineTo(crx + 7, cry + 5); ctx.lineTo(crx + 5, cry + 12);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,150,60,0.85)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(px + 9 + hash(x, y, 110 + i) * 46, py + 9 + hash(x, y, 120 + i) * 46, 1.7, 0, 7);
        ctx.fill();
      }
      if (x % 3 === 0) { // hanging cult banner at the tile's top corner
        const wave = Math.sin(G.time * 2.6 + x) * 2;
        ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(px + 55, py + 22); ctx.lineTo(px + 55, py + 2); ctx.stroke();
        ctx.fillStyle = '#93392e';
        ctx.beginPath();
        ctx.moveTo(px + 47, py + 3); ctx.lineTo(px + 63, py + 3);
        ctx.lineTo(px + 61, py + 17 + wave); ctx.lineTo(px + 55, py + 13 + wave);
        ctx.lineTo(px + 49, py + 17 + wave);
        ctx.closePath(); ctx.fill();
        text(ctx, '★', px + 55, py + 9, 9, '#ffd75e', 'center', 900);
      }
      const leftCh = tileChar(G.map, x - 1, y), rightCh = tileChar(G.map, x + 1, y);
      for (const [edge, postX] of [[leftCh !== 'g', px - 3], [rightCh !== 'g', px + TILE - 10]]) {
        if (!edge) continue;
        ctx.fillStyle = '#5c574e';
        ctx.fillRect(postX, py - 14, 10, TILE + 14);
        ctx.fillStyle = '#7d786e';
        ctx.fillRect(postX, py - 14, 10, 8);
        ctx.fillRect(postX - 2, py - 19, 14, 7);
        ctx.strokeStyle = 'rgba(30,28,24,0.7)'; ctx.lineWidth = 1.6;
        ctx.strokeRect(postX, py - 14, 10, TILE + 14);
        ctx.fillStyle = '#ff8a3c'; // ember bowl crowning the post
        ctx.beginPath(); ctx.arc(postX + 5, py - 22, 4.6, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd75e';
        ctx.beginPath(); ctx.arc(postX + 5, py - 23, 2.2, 0, 7); ctx.fill();
      }
    }
  }
  if (ch === 'F') {
    const trees = [[20, 38, 1], [42, 30, 0.85], [31, 50, 0.7]];
    for (const [tx, ty, s] of trees) {
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(px + tx - 2.5 * s, py + ty, 5 * s, 9 * s);
      for (let layer = 0; layer < 3; layer++) {
        const wdt = (26 - layer * 6) * s, top = py + ty - (12 + layer * 11) * s;
        ctx.fillStyle = ['#2e5c34', '#356b3c', '#3f7d46'][layer];
        ctx.beginPath();
        ctx.moveTo(px + tx - wdt / 2, top + 14 * s);
        ctx.lineTo(px + tx, top);
        ctx.lineTo(px + tx + wdt / 2, top + 14 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  if (ch === 'H') {
    ctx.strokeStyle = 'rgba(84,102,48,0.8)';
    ctx.lineWidth = 3;
    for (const [rx, ry] of [[32, 40], [32, 30]]) {
      ctx.beginPath();
      ctx.ellipse(px + rx, py + ry + 12, rx === 32 && ry === 40 ? 24 : 15, 10, 0, Math.PI, 0);
      ctx.stroke();
    }
    ctx.fillStyle = '#a8b878';
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 52); ctx.lineTo(px + 32, py + 18); ctx.lineTo(px + 50, py + 52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,240,0.75)';
    ctx.beginPath();
    ctx.moveTo(px + 26, py + 29); ctx.lineTo(px + 32, py + 18); ctx.lineTo(px + 38, py + 29);
    ctx.lineTo(px + 32, py + 25); ctx.closePath(); ctx.fill();
  }
  if (ch === '~') {
    ctx.strokeStyle = 'rgba(190,230,250,0.65)';
    ctx.lineWidth = 2.5;
    const drift = (G.time * 14 + h1 * 40) % 22;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18;
      ctx.beginPath();
      for (let sx = 0; sx <= TILE; sx += 8) {
        const yy = wy + Math.sin((sx + drift * 2 + i * 9) / 9) * 2.4;
        if (sx === 0) ctx.moveTo(px + sx, yy); else ctx.lineTo(px + sx, yy);
      }
      ctx.stroke();
    }
  }
  if (ch === '=') {
    ctx.fillStyle = '#3d7ea6';
    ctx.fillRect(px, py, TILE, 7); ctx.fillRect(px, py + TILE - 7, TILE, 7);
    ctx.strokeStyle = 'rgba(70,48,24,0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath(); ctx.moveTo(px + 6 + i * 13, py + 8); ctx.lineTo(px + 6 + i * 13, py + 56); ctx.stroke();
    }
    ctx.fillStyle = '#6e4f2a';
    ctx.fillRect(px, py + 6, TILE, 5); ctx.fillRect(px, py + TILE - 11, TILE, 5);
  }
  if (ch === '#') {
    ctx.fillStyle = '#7d786e';
    ctx.fillRect(px + 2, py + 6, TILE - 4, TILE - 10);
    ctx.fillStyle = '#8d887c';
    ctx.fillRect(px + 2, py + 6, TILE - 4, 10);
    ctx.strokeStyle = 'rgba(40,38,34,0.7)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      const yy = py + 16 + row * 15;
      ctx.beginPath(); ctx.moveTo(px + 2, yy); ctx.lineTo(px + TILE - 2, yy); ctx.stroke();
      for (let col = 0; col < 3; col++) {
        const xx = px + 12 + col * 20 + (row % 2) * 9;
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 15); ctx.stroke();
      }
    }
    ctx.fillStyle = '#5c574e';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 15, py + 1, 10, 7);
  }
  if (ch === 'R') {
    ctx.fillStyle = '#a9a58e';
    ctx.fillRect(px + 8, py + 22, 10, 30);
    ctx.fillRect(px + 44, py + 14, 10, 38);
    ctx.fillStyle = '#bdb99f';
    ctx.fillRect(px + 5, py + 17, 16, 7);
    ctx.fillRect(px + 41, py + 9, 16, 7);
    ctx.fillRect(px + 5, py + 50, 16, 6);
    ctx.fillRect(px + 41, py + 50, 16, 6);
    ctx.strokeStyle = 'rgba(70,68,52,0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 8, py + 22, 10, 30);
    ctx.strokeRect(px + 44, py + 14, 10, 38);
    ctx.fillStyle = 'rgba(90,88,66,0.5)';
    ctx.beginPath(); ctx.ellipse(px + 32, py + 54, 13, 5, 0, 0, 7); ctx.fill();
  }
  if (ch === 'T' || ch === 'B') {
    ctx.fillStyle = '#b5ad92';
    ctx.beginPath(); ctx.ellipse(px + 32, py + 48, 24, 10, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(80,74,54,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(px + 32, py + 48, 24, 10, 0, 0, 7); ctx.stroke();
    if (ch === 'B') {
      // the Banner Stone: gold glow ring so the objective tile reads at a glance
      const pulse = 0.5 + 0.5 * Math.sin(G.time * 3.2);
      const glow = ctx.createRadialGradient(px + 32, py + 34, 4, px + 32, py + 34, 34);
      glow.addColorStop(0, `rgba(255,205,80,${0.42 + pulse * 0.18})`);
      glow.addColorStop(1, 'rgba(255,205,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 2, py, TILE + 4, TILE);
      ctx.strokeStyle = `rgba(255,215,94,${0.75 + pulse * 0.25})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(px + 32, py + 47, 27, 11.5, 0, 0, 7); ctx.stroke();
    }
    // banner pole + pennant (gold for fort, big ember banner for the Banner Stone)
    const poleX = ch === 'B' ? px + 40 : px + 46;
    ctx.strokeStyle = '#4c3a22'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(poleX, py + 50); ctx.lineTo(poleX, py + (ch === 'B' ? 3 : 8)); ctx.stroke();
    const wave = Math.sin(G.time * 3 + x) * 3;
    if (ch === 'B') {
      ctx.fillStyle = '#e86a2a';
      ctx.beginPath();
      ctx.moveTo(poleX, py + 4);
      ctx.quadraticCurveTo(poleX + 15, py + 6 + wave, poleX + 23, py + 13 + wave);
      ctx.quadraticCurveTo(poleX + 13, py + 16 + wave, poleX, py + 21);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(90,40,14,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
      text(ctx, '✦', poleX + 8, py + 12 + wave * 0.6, 12, '#ffe9b0', 'center', 900);
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath(); ctx.arc(poleX, py + 3, 3.4, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = '#d9a83c';
      ctx.beginPath();
      ctx.moveTo(px + 46, py + 9);
      ctx.quadraticCurveTo(px + 58, py + 12 + wave, px + 62, py + 17 + wave);
      ctx.quadraticCurveTo(px + 54, py + 20 + wave, px + 46, py + 24);
      ctx.closePath(); ctx.fill();
    }
    if (ch === 'B') {
      ctx.fillStyle = '#8d887c';
      ctx.fillRect(px + 10, py + 28, 22, 22);
      ctx.fillStyle = '#a39d8d';
      ctx.fillRect(px + 7, py + 22, 28, 8);
      ctx.strokeStyle = 'rgba(52,48,40,0.65)'; ctx.lineWidth = 1.8;
      ctx.strokeRect(px + 10, py + 28, 22, 22);
      text(ctx, '✦', px + 21, py + 40, 19, '#ffd75e', 'center', 900);
      // name tag pinned to the tile's bottom edge
      ctx.fillStyle = 'rgba(46,30,10,0.92)';
      rr(ctx, px + 4, py + 50, 56, 13, 4); ctx.fill();
      ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 1.2;
      rr(ctx, px + 4, py + 50, 56, 13, 4); ctx.stroke();
      text(ctx, '✦ BANNER', px + 32, py + 56.8, 9.5, '#ffe9b0', 'center', 900);
    }
  }
  if (ch === 'L') {
    const pulse = 0.5 + 0.5 * Math.sin(G.time * 2.4 + h1 * 9);
    // molten glow bleeding from the tile centre
    const glow = ctx.createRadialGradient(px + 32, py + 32, 4, px + 32, py + 32, 40);
    glow.addColorStop(0, `rgba(255,${140 + Math.floor(pulse * 40)},45,0.55)`);
    glow.addColorStop(1, 'rgba(255,110,35,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(70,24,12,0.85)'; // cooling crust plates
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 14 + hash(x, y, 90 + i) * 36, py + 14 + hash(x, y, 95 + i) * 36,
        10 + hash(x, y, 97 + i) * 7, 6 + hash(x, y, 99 + i) * 4, h2 * 3, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = `rgba(255,${130 + Math.floor(pulse * 60)},40,0.95)`; // bright cracks
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      const sx = px + 6 + hash(x, y, 50 + i) * 22, sy = py + 8 + hash(x, y, 60 + i) * 48;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 12, sy + (hash(x, y, 70 + i) - 0.5) * 12, sx + 26, sy + (hash(x, y, 80 + i) - 0.5) * 10);
      ctx.stroke();
    }
    // bubbling bright spots + rising embers
    for (let i = 0; i < 3; i++) {
      const bx2 = px + 12 + hash(x, y, 130 + i) * 40;
      const by2 = py + 12 + hash(x, y, 140 + i) * 40;
      ctx.fillStyle = 'rgba(255,224,140,0.95)';
      ctx.beginPath(); ctx.arc(bx2, by2, 2.4 + hash(x, y, 150 + i) * 1.8, 0, 7); ctx.fill();
      const rise = (G.time * (9 + i * 4) + hash(x, y, 160 + i) * 30) % 30;
      ctx.fillStyle = `rgba(255,170,70,${0.85 - rise / 38})`;
      ctx.beginPath(); ctx.arc(bx2 + Math.sin(G.time * 3 + i * 2 + x) * 3, by2 - rise, 1.8, 0, 7); ctx.fill();
    }
  }
  if (ch === 'b') {
    const flick0 = 0.5 + 0.5 * Math.sin(G.time * 7 + x * 3 + y);
    const glow = ctx.createRadialGradient(px + 32, py + 26, 3, px + 32, py + 26, 38);
    glow.addColorStop(0, `rgba(255,150,60,${0.4 + flick0 * 0.2})`);
    glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 4, py - 4, TILE + 8, TILE + 8);
    ctx.fillStyle = '#4c4238';
    ctx.beginPath();
    ctx.moveTo(px + 20, py + 34); ctx.lineTo(px + 44, py + 34);
    ctx.lineTo(px + 39, py + 50); ctx.lineTo(px + 25, py + 50);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(px + 28, py + 50, 8, 8);
    const flick = Math.sin(G.time * 9 + x * 3 + y) * 2;
    ctx.fillStyle = '#ff8a3c';
    ctx.beginPath();
    ctx.moveTo(px + 22, py + 34);
    ctx.quadraticCurveTo(px + 27, py + 16 + flick, px + 32, py + 10 + flick);
    ctx.quadraticCurveTo(px + 37, py + 17 - flick, px + 42, py + 34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.moveTo(px + 27, py + 34);
    ctx.quadraticCurveTo(px + 30, py + 22, px + 32, py + 18 + flick);
    ctx.quadraticCurveTo(px + 35, py + 23, px + 37, py + 34);
    ctx.closePath(); ctx.fill();
  }
  // Battle 3 sits in the keep's ash-light: a warm dusk tint over everything
  // but the lava itself, so the gate reads different from the vale at a glance.
  if (G.battleIdx === 2 && ch !== 'L') {
    ctx.fillStyle = 'rgba(74,30,16,0.16)';
    ctx.fillRect(px, py, TILE, TILE);
  }
  ctx.strokeStyle = 'rgba(30,38,22,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ------------------------------------------------------------------ units
// Each class gets a distinct silhouette drawn from shapes: shield and plume
// for the Knight, hood and longbow for the Ranger, pointed hat and orb staff
// for the Pyromancer, white robe and cross staff for the Cleric, crouched
// cloak and daggers for the Rogue; hulking Brute, masked Cultist, quadruped
// Ash Hound and the caped, horn-helmed Ash Captain for the enemy.
function drawFigure(ctx, u, cx, cy, s, time) {
  const c = CLASSES[u.cls];
  const bob = Math.sin(time * 2.2 + u.id * 1.7) * 1.1 * s;
  const y = cy + bob;
  const face = u.face.x < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(face * s, s);
  ctx.lineJoin = 'round';
  const skin = u.side === 'hero' ? '#f0c8a0' : '#c9a184';
  const outline = 'rgba(20,16,12,0.92)';
  const shape = (fill, fn) => {
    ctx.beginPath(); fn();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = outline; ctx.lineWidth = 1.8; ctx.stroke();
  };
  const head = (hx, hy, r) => shape(skin, () => ctx.arc(hx, hy, r, 0, 7));

  if (u.cls === 'hound') {
    // quadruped: low body, ember mane, snapping jaw, tail
    shape(c.color, () => { ctx.ellipse(0, 6, 19, 9, 0, 0, 7); });
    shape(c.dark, () => { // legs
      ctx.rect(-15, 10, 5, 11); ctx.rect(-6, 11, 5, 10); ctx.rect(7, 11, 5, 10); ctx.rect(14, 10, 5, 11);
    });
    shape(c.color, () => { // head + snout
      ctx.moveTo(12, -2); ctx.lineTo(24, 2); ctx.lineTo(27, 7); ctx.lineTo(18, 10); ctx.lineTo(11, 7);
      ctx.closePath();
    });
    shape(c.accent, () => { // ember mane spikes
      for (let i = 0; i < 4; i++) {
        const mx = 8 - i * 7;
        ctx.moveTo(mx, -3); ctx.lineTo(mx - 3, -13 - (i % 2) * 3); ctx.lineTo(mx - 7, -2);
      }
      ctx.closePath();
    });
    ctx.strokeStyle = c.dark; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-18, 2); ctx.quadraticCurveTo(-26, -4, -24, -12); ctx.stroke();
    ctx.fillStyle = '#ffcf5e';
    ctx.beginPath(); ctx.arc(18, 2, 2.1, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(23, 7); ctx.lineTo(25, 11); ctx.lineTo(26.5, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
    return;
  }

  const big = u.cls === 'captain' ? 1.16 : u.cls === 'brute' ? 1.1 : 1;
  ctx.scale(big, big);

  if (u.cls === 'captain') { // sweeping cape behind everything, gold-trimmed
    shape('#7e2a1e', () => {
      ctx.moveTo(-7, -15); ctx.quadraticCurveTo(-28, 0, -24, 26);
      ctx.lineTo(-14, 21); ctx.lineTo(-5, 26); ctx.lineTo(3, 21); ctx.lineTo(10, 25);
      ctx.quadraticCurveTo(4, 0, 5, -15); ctx.closePath();
    });
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, 26); ctx.lineTo(-14, 21); ctx.lineTo(-5, 26); ctx.lineTo(3, 21); ctx.lineTo(10, 25);
    ctx.stroke();
  }
  if (u.cls === 'rogue') { // crouched cloak
    shape(c.color, () => {
      ctx.moveTo(-13, 22); ctx.quadraticCurveTo(-15, -6, -2, -14);
      ctx.quadraticCurveTo(12, -12, 13, 4); ctx.lineTo(10, 22); ctx.closePath();
    });
    head(3, -13, 7);
    shape(c.dark, () => { // hood
      ctx.moveTo(-5, -12); ctx.quadraticCurveTo(2, -24, 11, -17);
      ctx.quadraticCurveTo(13, -10, 9, -7); ctx.quadraticCurveTo(2, -12, -5, -12);
      ctx.closePath();
    });
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 2.6; // twin daggers
    ctx.beginPath(); ctx.moveTo(11, 6); ctx.lineTo(20, 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9, 8); ctx.lineTo(-17, 14); ctx.stroke();
    ctx.fillStyle = c.accent;
    ctx.fillRect(-3, 2, 12, 3.4);
  } else if (u.cls === 'knight' || u.cls === 'captain' || u.cls === 'brute') {
    // armored torso + legs
    shape(c.dark, () => { ctx.rect(-8, 10, 6.5, 13); ctx.rect(2, 10, 6.5, 13); });
    shape(c.color, () => {
      ctx.moveTo(-12, -10); ctx.lineTo(12, -10); ctx.lineTo(9, 13); ctx.lineTo(-9, 13);
      ctx.closePath();
    });
    ctx.fillStyle = c.accent;
    ctx.fillRect(-9, 8, 18, 3.6);
    if (u.cls === 'knight') {
      head(0, -17, 7.5);
      shape('#b9c6d4', () => { ctx.arc(0, -19, 8.4, Math.PI, 0); ctx.lineTo(8.4, -15); ctx.lineTo(-8.4, -15); ctx.closePath(); });
      shape(c.accent, () => { // plume
        ctx.moveTo(-2, -27); ctx.quadraticCurveTo(-13, -26, -15, -17);
        ctx.quadraticCurveTo(-8, -20, -3, -21); ctx.closePath();
      });
      shape('#d7e2ee', () => { // big kite shield
        ctx.moveTo(9, -9); ctx.lineTo(21, -6); ctx.lineTo(20, 9);
        ctx.quadraticCurveTo(15, 17, 11, 19); ctx.quadraticCurveTo(8, 8, 9, -9);
        ctx.closePath();
      });
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.moveTo(11.5, -5); ctx.lineTo(18.5, -3.4); ctx.lineTo(17.8, 7);
      ctx.quadraticCurveTo(14.6, 12, 12.4, 13); ctx.closePath(); ctx.fill();
      text(ctx, '✦', 15, 3, 10, '#ffd75e', 'center', 800);
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 3; // sword
      ctx.beginPath(); ctx.moveTo(-11, -2); ctx.lineTo(-19, -14); ctx.stroke();
    } else if (u.cls === 'captain') {
      head(0, -17, 7.5);
      shape('#e8ddc8', () => { // big swept horns, drawn first so the helm caps them
        ctx.moveTo(-6, -23); ctx.quadraticCurveTo(-19, -30, -21, -17);
        ctx.quadraticCurveTo(-14, -20, -6, -18); ctx.closePath();
        ctx.moveTo(6, -23); ctx.quadraticCurveTo(19, -30, 21, -17);
        ctx.quadraticCurveTo(14, -20, 6, -18); ctx.closePath();
      });
      shape('#3a3f47', () => { ctx.arc(0, -18, 8.8, Math.PI, 0); ctx.lineTo(8.8, -12.5); ctx.lineTo(-8.8, -12.5); ctx.closePath(); });
      ctx.fillStyle = '#ffd75e'; // gold helm band + centre crest
      ctx.fillRect(-8.8, -15.5, 17.6, 3);
      ctx.beginPath();
      ctx.moveTo(-2.4, -26.5); ctx.lineTo(0, -31); ctx.lineTo(2.4, -26.5);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffcf5e'; // glowing eyes under the helm
      ctx.fillRect(-5, -12, 3.4, 2.4); ctx.fillRect(2, -12, 3.4, 2.4);
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 3.6; // greatsword
      ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(23, -16); ctx.stroke();
      ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, 5); ctx.lineTo(14, 0); ctx.stroke();
      text(ctx, '★', 0, 0, 13, '#ffd75e', 'center', 800);
    } else { // brute: bare arms, cleaver, mohawk
      shape(skin, () => { ctx.ellipse(-14, 0, 5.5, 11, 0.25, 0, 7); });
      shape(skin, () => { ctx.ellipse(14, -1, 5.5, 11, -0.3, 0, 7); });
      head(0, -16, 7.5);
      shape(c.accent, () => {
        ctx.moveTo(-3, -23); ctx.lineTo(0, -31); ctx.lineTo(3, -23);
        ctx.lineTo(6, -29); ctx.lineTo(7, -21); ctx.lineTo(-6, -21); ctx.lineTo(-6, -28);
        ctx.closePath();
      });
      shape('#c8ccd2', () => { // cleaver
        ctx.moveTo(16, -8); ctx.lineTo(27, -13); ctx.lineTo(26, -2); ctx.lineTo(17, 1);
        ctx.closePath();
      });
      ctx.fillStyle = c.accent;
      ctx.fillRect(-11, -11, 22, 4); // war paint band
    }
  } else if (u.cls === 'ranger' || u.cls === 'archer') {
    shape(c.dark, () => { ctx.rect(-7, 10, 6, 13); ctx.rect(2, 10, 6, 13); });
    shape(c.color, () => {
      ctx.moveTo(-10, -10); ctx.lineTo(10, -10); ctx.lineTo(8, 13); ctx.lineTo(-8, 13);
      ctx.closePath();
    });
    ctx.fillStyle = c.accent; ctx.fillRect(-8, 6, 16, 3.2);
    head(0, -16, 7.2);
    shape(c.dark, () => { // hood
      ctx.moveTo(-8, -13); ctx.quadraticCurveTo(-7, -25, 2, -25);
      ctx.quadraticCurveTo(10, -24, 9, -13); ctx.quadraticCurveTo(4, -18, -1, -18);
      ctx.quadraticCurveTo(-6, -18, -8, -13); ctx.closePath();
    });
    // longbow held forward, string + nocked arrow
    ctx.strokeStyle = '#6e4f2a'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(13, -2, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.4;
    const bx = 13 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(10, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
    ctx.strokeStyle = '#e8ddc8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(24, -2); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(24, -4.4); ctx.lineTo(29, -2); ctx.lineTo(24, 0.4); ctx.closePath(); ctx.fill();
    // quiver on the back
    shape('#7a5a36', () => { ctx.rect(-14, -12, 5.5, 15); });
  } else if (u.cls === 'pyro' || u.cls === 'cultist' || u.cls === 'cleric') {
    // flowing robe
    shape(c.color, () => {
      ctx.moveTo(-7, -11); ctx.lineTo(7, -11);
      ctx.quadraticCurveTo(13, 8, 14, 23); ctx.lineTo(-14, 23);
      ctx.quadraticCurveTo(-12, 6, -7, -11); ctx.closePath();
    });
    ctx.fillStyle = c.accent;
    ctx.fillRect(-8.5, 4, 17, 3.4);
    head(0, -16, 7.2);
    if (u.cls === 'pyro') {
      shape(c.dark, () => { // tall pointed hat, bent tip
        ctx.moveTo(-10, -19); ctx.lineTo(10, -19); ctx.lineTo(3, -21);
        ctx.quadraticCurveTo(1, -34, 9, -38); ctx.quadraticCurveTo(2, -30, -3, -21);
        ctx.closePath();
      });
      ctx.fillStyle = c.accent; ctx.fillRect(-9, -21.5, 18, 3.4);
      // staff with ember orb
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(15, -18); ctx.stroke();
      const glow = 0.6 + 0.4 * Math.sin(time * 5 + u.id);
      ctx.fillStyle = `rgba(255,150,50,${0.35 * glow})`;
      ctx.beginPath(); ctx.arc(15.5, -23, 9.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath(); ctx.arc(15.5, -23, 5.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe2a8';
      ctx.beginPath(); ctx.arc(14, -25, 2.2, 0, 7); ctx.fill();
    } else if (u.cls === 'cultist') {
      shape(c.dark, () => { // deep hood
        ctx.moveTo(-9, -12); ctx.quadraticCurveTo(-9, -26, 0, -27);
        ctx.quadraticCurveTo(9, -26, 9, -12); ctx.quadraticCurveTo(4, -17, 0, -17);
        ctx.quadraticCurveTo(-5, -17, -9, -12); ctx.closePath();
      });
      shape('#e8ddc8', () => { // horned bone mask
        ctx.ellipse(0, -15, 6, 7, 0, 0, 7);
        ctx.moveTo(-5, -20); ctx.quadraticCurveTo(-11, -24, -11, -17);
        ctx.quadraticCurveTo(-7, -18, -5, -17); ctx.closePath();
        ctx.moveTo(5, -20); ctx.quadraticCurveTo(11, -24, 11, -17);
        ctx.quadraticCurveTo(7, -18, 5, -17); ctx.closePath();
      });
      ctx.fillStyle = '#ff7a3c';
      ctx.beginPath(); ctx.arc(-2.4, -16, 1.5, 0, 7); ctx.arc(2.4, -16, 1.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#3a2c20'; ctx.lineWidth = 3; // crooked staff
      ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(11, -14); ctx.quadraticCurveTo(16, -19, 13, -23); ctx.stroke();
      ctx.fillStyle = '#ff7a3c';
      ctx.beginPath(); ctx.arc(13.5, -20, 3.4, 0, 7); ctx.fill();
    } else { // cleric: circlet, cross staff, sun emblem
      ctx.strokeStyle = '#d9a83c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -18, 7.6, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.fillStyle = '#f4c542';
      ctx.beginPath(); ctx.arc(0, -25.5, 2.6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(13, -20); ctx.stroke();
      ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(13, -27); ctx.lineTo(13, -15);
      ctx.moveTo(8, -22.5); ctx.lineTo(18, -22.5);
      ctx.stroke();
      text(ctx, '✚', 0, -1, 13, '#c9972e', 'center', 800);
    }
  }
  ctx.restore();
}

// HP bar colour by team: heroes always green, enemies always orange/red, so
// the two sides read apart even before the numbers register.
function hpColor(side, frac) {
  if (side === 'hero') return frac > 0.5 ? '#58c95e' : frac > 0.25 ? '#86c24a' : '#c2c93c';
  return frac > 0.5 ? '#e86a2a' : frac > 0.25 ? '#e84c3c' : '#ff2e1e';
}

function drawUnit(ctx, G, u) {
  if (u.dead && u.alpha <= 0) return;
  const cx = u.px, cy = u.py;
  ctx.save();
  ctx.globalAlpha = u.alpha;
  // team base ring under the unit (heroes blue, enemies red)
  ctx.beginPath();
  ctx.ellipse(cx, cy + 26, 25, 9.5, 0, 0, 7);
  ctx.fillStyle = u.side === 'hero' ? 'rgba(64,140,255,0.55)' : 'rgba(235,70,50,0.55)';
  ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#9cc8ff' : '#ff9a86';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  if (u.acted && !u.dead) { // spent this round: dimmed
    ctx.beginPath(); ctx.ellipse(cx, cy + 26, 25, 9.5, 0, 0, 7);
    ctx.fillStyle = 'rgba(20,20,24,0.35)'; ctx.fill();
  }
  // guard-aura ring for the knight
  if (u.cls === 'knight' && !u.dead) {
    ctx.beginPath();
    ctx.ellipse(cx, cy + 26, 32 + Math.sin(G.time * 3) * 1.6, 12, 0, 0, 7);
    ctx.strokeStyle = 'rgba(255,215,94,0.8)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // the Ash Captain burns inside a gold/red aura ring
  if (u.cls === 'captain' && !u.dead) {
    const pulse = 0.5 + 0.5 * Math.sin(G.time * 4);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 26, 33 + pulse * 2.5, 12.5, 0, 0, 7);
    ctx.strokeStyle = `rgba(255,${90 + Math.floor(pulse * 60)},40,0.95)`;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy + 26, 38 + pulse * 2.5, 14.5, 0, 0, 7);
    ctx.strokeStyle = 'rgba(255,215,94,0.85)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.beginPath(); // soft shadow
  ctx.ellipse(cx, cy + 27, 19, 6.5, 0, 0, 7);
  ctx.fillStyle = 'rgba(20,26,16,0.38)';
  ctx.fill();
  drawFigure(ctx, u, cx, cy, 1.12, G.time);
  if (u.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, u.flash) * u.alpha;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(cx, cy, 21, 30, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = u.alpha;
  }
  ctx.restore();
}

// Icon chip, status marks, boss nameplate and HP bar — drawn in a second pass
// after the fireball blast layer so they never get buried under the flames.
function drawUnitTags(ctx, G, u) {
  if (u.dead && u.alpha <= 0) return;
  const cx = u.px, cy = u.py;
  ctx.save();
  ctx.globalAlpha = u.alpha;
  // class icon chip, top-left of the tile
  const c = CLASSES[u.cls];
  ctx.fillStyle = u.side === 'hero' ? '#1d3a5f' : '#5f2118';
  rr(ctx, cx - 31, cy - 33, 18, 18, 4); ctx.fill();
  ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, c.icon, cx - 22, cy - 23.5, 12, '#fff', 'center', 800);
  if (u.rally > 0) text(ctx, '▲', cx + 26, cy - 25, 13, '#ffd75e', 'center', 800);
  if (u.shieldWall) text(ctx, '⛨', cx + 26, cy - 25, 14, '#bcd8ff', 'center', 800);
  // boss nameplate floating over the Ash Captain
  if (u.cls === 'captain' && !u.dead) {
    const label = '★ ASH CAPTAIN ★';
    ctx.font = `900 11px ${FONT}`;
    const lw = ctx.measureText(label).width + 18;
    ctx.fillStyle = 'rgba(46,16,10,0.94)';
    rr(ctx, cx - lw / 2, cy - 58, lw, 17, 5); ctx.fill();
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 1.6;
    rr(ctx, cx - lw / 2, cy - 58, lw, 17, 5); ctx.stroke();
    text(ctx, label, cx, cy - 49.2, 11, '#ffe9b0', 'center', 900);
  }
  // HP bar with numbers — bold enough to read at half size
  const bw = 54, bx = cx - bw / 2, by = cy + 30;
  ctx.fillStyle = 'rgba(16,18,14,0.88)';
  rr(ctx, bx - 1.5, by - 1.5, bw + 3, 12.5, 3); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxhp);
  ctx.fillStyle = hpColor(u.side, frac);
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 9.5, 2.5); ctx.fill(); }
  text(ctx, `${Math.max(0, u.hp)}/${u.maxhp}`, cx, by + 5, 10.5, '#fff', 'center', 800);
  ctx.restore();
}

// --------------------------------------------------------------- overlays
// Fireball blast, layer 1 (under the units): scorched earth, flame tongues on
// every tile of the 3x3 and the white-hot core. Layer 2 (over the units, in
// drawBlastTop) adds the shockwave ring and sparks at low alpha so figures
// and HP bars stay readable through the explosion.
function drawBlastBase(ctx, G) {
  const b = G.blast;
  if (!b) return;
  const cx = tileCx(b.x), cy = tileCy(b.y);
  const t = Math.min(1, b.age / 0.55); // 0..1 across the visible blast
  const fade = b.age > 0.75 ? Math.max(0, 1 - (b.age - 0.75) / 0.3) : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = b.x + dx, y = b.y + dy;
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
    ctx.fillStyle = 'rgba(46,22,12,0.5)'; // scorch
    ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    ctx.strokeStyle = 'rgba(255,150,50,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    // three flame tongues per tile, deterministic shapes
    for (let i = 0; i < 3; i++) {
      const fx = px + 14 + i * 18 + hash(x, y, 200 + i) * 8;
      const fh = (24 + hash(x, y, 210 + i) * 18) * (0.55 + t * 0.45);
      const sway = (hash(x, y, 220 + i) - 0.5) * 12;
      ctx.fillStyle = i === 1 ? 'rgba(255,140,40,0.88)' : 'rgba(232,90,26,0.82)';
      ctx.beginPath();
      ctx.moveTo(fx - 9, py + 58);
      ctx.quadraticCurveTo(fx - 7, py + 58 - fh * 0.6, fx + sway, py + 58 - fh);
      ctx.quadraticCurveTo(fx + 7, py + 58 - fh * 0.55, fx + 9, py + 58);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,214,110,0.9)';
      ctx.beginPath();
      ctx.moveTo(fx - 4.5, py + 58);
      ctx.quadraticCurveTo(fx - 3, py + 58 - fh * 0.38, fx + sway * 0.7, py + 58 - fh * 0.62);
      ctx.quadraticCurveTo(fx + 3.5, py + 58 - fh * 0.34, fx + 4.5, py + 58);
      ctx.closePath(); ctx.fill();
    }
  }
  // white-hot core at the impact tile
  const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, 58);
  core.addColorStop(0, 'rgba(255,246,210,0.85)');
  core.addColorStop(0.35, 'rgba(255,180,70,0.62)');
  core.addColorStop(1, 'rgba(255,110,35,0)');
  ctx.fillStyle = core;
  ctx.beginPath(); ctx.arc(cx, cy, 58, 0, 7); ctx.fill();
  ctx.restore();
}

function drawBlastTop(ctx, G) {
  const b = G.blast;
  if (!b) return;
  const cx = tileCx(b.x), cy = tileCy(b.y);
  const t = Math.min(1, b.age / 0.55);
  const fade = b.age > 0.75 ? Math.max(0, 1 - (b.age - 0.75) / 0.3) : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  // translucent fire glow over the whole 3x3
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 118);
  glow.addColorStop(0, 'rgba(255,160,60,0.25)');
  glow.addColorStop(1, 'rgba(255,110,35,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 118, cy - 118, 236, 236);
  // shockwave ring racing out to the edge of the 3x3
  const ringR = 26 + t * 92;
  ctx.strokeStyle = `rgba(255,226,160,${0.9 - t * 0.45})`;
  ctx.lineWidth = 6 - t * 3.4;
  ctx.beginPath(); ctx.ellipse(cx, cy + 8, ringR, ringR * 0.82, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = `rgba(255,130,45,${0.75 - t * 0.4})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 8, ringR * 0.78, ringR * 0.64, 0, 0, 7); ctx.stroke();
  // sparks flung outward, deterministic angles
  for (let i = 0; i < 26; i++) {
    const ang = hash(i, 31) * Math.PI * 2;
    const dist = 20 + t * (58 + hash(i, 32) * 62);
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist * 0.82 - t * 16;
    ctx.fillStyle = i % 3 ? 'rgba(255,190,90,0.95)' : 'rgba(255,240,200,0.95)';
    ctx.beginPath(); ctx.arc(sx, sy, 2.6 - t * 1.1, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawOverlays(ctx, G) {
  const active = G.active;
  const showMove = G.range && G.mode !== 'target' && G.mode !== 'aoe' && G.mode !== 'heal';
  const showAttack = G.attackSet && (G.mode === 'move' || G.mode === 'target');
  const moveKeys = new Set(showMove ? [...G.range.keys()] : []);
  // blue move range: light wash so terrain shows through, hard border only
  // where the range actually ends
  if (showMove) {
    for (const node of G.range.values()) {
      if (active && node.x === active.x && node.y === active.y) continue;
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(70,150,255,0.22)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(150,205,255,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
    }
    ctx.strokeStyle = 'rgba(125,190,255,0.98)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const node of G.range.values()) {
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      if (!moveKeys.has(key(node.x, node.y - 1))) { ctx.moveTo(px, py + 1.5); ctx.lineTo(px + TILE, py + 1.5); }
      if (!moveKeys.has(key(node.x, node.y + 1))) { ctx.moveTo(px, py + TILE - 1.5); ctx.lineTo(px + TILE, py + TILE - 1.5); }
      if (!moveKeys.has(key(node.x - 1, node.y))) { ctx.moveTo(px + 1.5, py); ctx.lineTo(px + 1.5, py + TILE); }
      if (!moveKeys.has(key(node.x + 1, node.y))) { ctx.moveTo(px + TILE - 1.5, py); ctx.lineTo(px + TILE - 1.5, py + TILE); }
    }
    ctx.stroke();
  }
  // red attack range: light fill + bold corner ticks. Tiles that are also in
  // move range get red hatching instead of a second fill, so the overlap
  // never mixes into muddy purple — blue wash, red hatch, both readable.
  if (showAttack) {
    for (const t of G.attackSet) {
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      const overlap = moveKeys.has(key(t.x, t.y));
      if (overlap) {
        ctx.save();
        ctx.beginPath(); ctx.rect(px + 2, py + 2, TILE - 4, TILE - 4); ctx.clip();
        ctx.strokeStyle = 'rgba(255,80,55,0.6)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let d = -TILE; d < TILE; d += 15) {
          ctx.moveTo(px + d, py + TILE);
          ctx.lineTo(px + d + TILE, py);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(240,70,50,0.16)';
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      }
      ctx.strokeStyle = 'rgba(255,92,64,0.98)';
      ctx.lineWidth = 3.2;
      const L = 15;
      ctx.beginPath();
      ctx.moveTo(px + 2.5, py + 2.5 + L); ctx.lineTo(px + 2.5, py + 2.5); ctx.lineTo(px + 2.5 + L, py + 2.5);
      ctx.moveTo(px + TILE - 2.5 - L, py + 2.5); ctx.lineTo(px + TILE - 2.5, py + 2.5); ctx.lineTo(px + TILE - 2.5, py + 2.5 + L);
      ctx.moveTo(px + TILE - 2.5, py + TILE - 2.5 - L); ctx.lineTo(px + TILE - 2.5, py + TILE - 2.5); ctx.lineTo(px + TILE - 2.5 - L, py + TILE - 2.5);
      ctx.moveTo(px + 2.5 + L, py + TILE - 2.5); ctx.lineTo(px + 2.5, py + TILE - 2.5); ctx.lineTo(px + 2.5, py + TILE - 2.5 - L);
      ctx.stroke();
    }
  }
  // fireball 3x3 targeting footprint (not once it has landed — the blast
  // itself marks the area then)
  if (G.mode === 'aoe' && G.hover && !G.aoeResult) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = G.hover.x + dx, y = G.hover.y + dy;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
      ctx.fillStyle = dx === 0 && dy === 0 ? 'rgba(255,120,30,0.42)' : 'rgba(255,90,30,0.26)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#ffb03a'; ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  // heal targets glow
  if (G.mode === 'heal') {
    for (const u of G.units) {
      if (u.dead || u.side !== 'hero') continue;
      ctx.beginPath();
      ctx.ellipse(tileCx(u.x), tileCy(u.y) + 25, 26, 10, 0, 0, 7);
      ctx.strokeStyle = '#7de08a'; ctx.lineWidth = 2.6; ctx.stroke();
    }
  }
  // path preview with per-tile terrain costs
  if (G.pathPreview && G.pathPreview.length > 1) {
    ctx.lineJoin = 'round';
    for (const [style, width] of [['rgba(70,48,8,0.85)', 8], ['#ffe27a', 4.5]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      G.pathPreview.forEach((p, i) => {
        const cx = tileCx(p.x), cy = tileCy(p.y) + 18;
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe27a';
    for (const p of G.pathPreview.slice(1)) {
      ctx.beginPath(); ctx.arc(tileCx(p.x), tileCy(p.y) + 18, 4.6, 0, 7); ctx.fill();
    }
    const end = G.pathPreview[G.pathPreview.length - 1];
    if (G.pathCost != null) {
      ctx.fillStyle = 'rgba(24,26,20,0.88)';
      rr(ctx, tileCx(end.x) - 21, tileCy(end.y) - 44, 42, 19, 5); ctx.fill();
      text(ctx, `cost ${G.pathCost}`, tileCx(end.x), tileCy(end.y) - 34, 12, '#ffe27a', 'center', 800);
    }
  }
  // enemy intent markers: who each enemy plans to hit next
  if (G.intents && G.screen === 'battle') {
    for (const intent of G.intents) {
      const { unit, target } = intent;
      if (!target || unit.dead || target.dead) continue;
      const ux = tileCx(unit.x), uy = tileCy(unit.y);
      ctx.fillStyle = '#c22e1e';
      ctx.beginPath(); ctx.arc(ux + 24, uy - 26, 10, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffd9d2'; ctx.lineWidth = 1.6; ctx.stroke();
      text(ctx, '!', ux + 24, uy - 25.5, 14, '#fff', 'center', 900);
      ctx.strokeStyle = 'rgba(240,80,55,0.4)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(ux, uy - 8);
      ctx.quadraticCurveTo((ux + tileCx(target.x)) / 2, Math.min(uy, tileCy(target.y)) - 34,
        tileCx(target.x), tileCy(target.y) - 12);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // active unit marker + hover/cursor frames
  if (active && !active.dead && G.screen === 'battle') {
    const px = BOARD_X + active.x * TILE, py = BOARD_Y + active.y * TILE;
    ctx.strokeStyle = active.side === 'hero' ? '#ffd75e' : '#ff6a55';
    ctx.lineWidth = 3.4;
    rr(ctx, px + 2.5, py + 2.5, TILE - 5, TILE - 5, 7); ctx.stroke();
    const bobY = Math.sin(G.time * 4) * 3;
    ctx.fillStyle = active.side === 'hero' ? '#ffd75e' : '#ff6a55';
    ctx.beginPath();
    ctx.moveTo(tileCx(active.x) - 8, py - 13 + bobY);
    ctx.lineTo(tileCx(active.x) + 8, py - 13 + bobY);
    ctx.lineTo(tileCx(active.x), py - 3 + bobY);
    ctx.closePath(); ctx.fill();
  }
  if (G.hover && G.screen === 'battle') {
    const px = BOARD_X + G.hover.x * TILE, py = BOARD_Y + G.hover.y * TILE;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.4;
    rr(ctx, px + 4.5, py + 4.5, TILE - 9, TILE - 9, 6); ctx.stroke();
  }
  if (G.forecastInfo && G.forecastInfo.def && !G.forecastInfo.def.dead) {
    const d = G.forecastInfo.def;
    const px = BOARD_X + d.x * TILE, py = BOARD_Y + d.y * TILE;
    ctx.strokeStyle = '#ff4a38';
    ctx.lineWidth = 3.6;
    rr(ctx, px + 1.5, py + 1.5, TILE - 3, TILE - 3, 8); ctx.stroke();
    // expected-damage slice on the defender's HP bar
    const f = G.forecastInfo.f;
    const bw = 54, bx = tileCx(d.x) - bw / 2, by = tileCy(d.y) + 30;
    const from = Math.max(0, (d.hp - f.dmg) / d.maxhp) * bw;
    const to = (d.hp / d.maxhp) * bw;
    ctx.fillStyle = 'rgba(255,240,150,0.95)';
    ctx.fillRect(bx + from, by, Math.max(2, to - from), 9.5);
  }
}

// ---------------------------------------------------------------- top bar
function drawTopBar(ctx, G) {
  ctx.fillStyle = '#1c1a24';
  ctx.fillRect(0, 0, W, 66);
  ctx.fillStyle = '#e86a2a';
  ctx.fillRect(0, 66, W, 3);
  text(ctx, 'EMBER BANNER', 16, 22, 21, '#ffd75e', 'left', 800, SERIF);
  text(ctx, 'TACTICS', 16, 46, 13, '#cbbf9e', 'left', 700);
  const battle = BATTLES[G.battleIdx];
  text(ctx, battle ? battle.title : '', 196, 21, 17, '#f2ead8', 'left', 700);

  // turn-order chips: initiative sequence, active unit enlarged + highlighted
  const order = G.order.filter((u) => !u.dead);
  const chipW = 48, gap = 4;
  const totalW = order.length * (chipW + gap);
  let x = Math.min(880, W - totalW - 118);
  // objective + round, shrunk to fit the space before the turn-order chips
  const objectiveLine = `${battle ? battle.objective : ''}   ·   Round ${G.round}`;
  ctx.font = `600 14.5px ${FONT}`;
  const availW = Math.max(60, x - 208);
  const objSize = Math.min(14.5, 14.5 * availW / Math.max(1, ctx.measureText(objectiveLine).width));
  text(ctx, objectiveLine, 196, 45, objSize, '#ffb03a', 'left', 600);
  text(ctx, 'TURN ORDER →', x, 11, 11, '#c6bde4', 'left', 800);
  order.forEach((u, i) => {
    const isActive = u === G.active;
    const cx = x + i * (chipW + gap);
    const cy = isActive ? 17 : 21;
    const chh = isActive ? 45 : 41;
    ctx.fillStyle = u.acted ? '#2a2833' : u.side === 'hero' ? '#24466e' : '#6e2a22';
    rr(ctx, cx, cy, chipW, chh, 8); ctx.fill();
    ctx.strokeStyle = isActive ? '#ffd75e' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = isActive ? 3.2 : 1.5;
    rr(ctx, cx, cy, chipW, chh, 8); ctx.stroke();
    const c = CLASSES[u.cls];
    ctx.save();
    ctx.beginPath(); rr(ctx, cx, cy, chipW, chh, 8); ctx.clip();
    if (u.acted) ctx.globalAlpha = 0.45;
    drawFigure(ctx, { ...u, face: { x: 1, y: 0 }, id: u.id }, cx + chipW / 2, cy + chh - 13, 0.68, G.time);
    ctx.restore();
    // icon + HP on dark pills so they stay legible over the figure
    ctx.fillStyle = 'rgba(16,15,22,0.78)';
    rr(ctx, cx + 2.5, cy + 2.5, 16, 15, 4); ctx.fill();
    const hpTxt = `${u.hp}`;
    ctx.font = `800 12px ${FONT}`;
    const hpW = ctx.measureText(hpTxt).width + 9;
    rr(ctx, cx + chipW - hpW - 2.5, cy + 2.5, hpW, 15, 4); ctx.fill();
    text(ctx, c.icon, cx + 10.5, cy + 10.5, 12, '#fff', 'center', 800);
    text(ctx, hpTxt, cx + chipW - hpW / 2 - 2.5, cy + 10.5, 12,
      u.hp <= u.maxhp * 0.3 ? '#ff9a86' : u.side === 'hero' ? '#a8e8a0' : '#ffb59a', 'center', 800);
  });
  // mute button
  const bx = W - 104, by = 14;
  ctx.fillStyle = '#2c2a38';
  rr(ctx, bx, by, 88, 38, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.4;
  rr(ctx, bx, by, 88, 38, 8); ctx.stroke();
  text(ctx, G.muted ? '🔇 Sound off' : '🔊 Sound on', bx + 44, by + 19, 14, '#f2ead8', 'center', 700);
  G.buttons.push({ id: 'mute', x: bx, y: by, w: 88, h: 38 });
}

// ------------------------------------------------------------- side panel
function panelBox(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(28,26,36,0.96)';
  rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,90,0.35)';
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 10); ctx.stroke();
  if (title) text(ctx, title, x + 14, y + 16, 13, '#ffb03a', 'left', 800);
}

function statLine(ctx, x, y, label, value, color = '#f2ead8') {
  text(ctx, label, x, y, 14.5, '#c6bde4', 'left', 600);
  text(ctx, value, x + 118, y, 14.5, color, 'left', 700);
}

function drawPanel(ctx, G) {
  const x = PANEL_X, w = PANEL_W;
  let y = BOARD_Y;
  const focus = G.focusUnit || G.active;
  // active / inspected unit card
  panelBox(ctx, x, y, w, 138, focus === G.active ? 'ACTIVE UNIT' : 'INSPECTING');
  if (focus) {
    const c = CLASSES[focus.cls];
    ctx.save();
    ctx.beginPath(); rr(ctx, x + 14, y + 28, 84, 100, 8); ctx.clip();
    ctx.fillStyle = focus.side === 'hero' ? '#2c4a72' : '#6e3226';
    ctx.fillRect(x + 14, y + 28, 84, 100);
    drawFigure(ctx, { ...focus, face: { x: 1, y: 0 } }, x + 56, y + 84, 1.55, G.time);
    ctx.restore();
    ctx.strokeStyle = c.accent; ctx.lineWidth = 2;
    rr(ctx, x + 14, y + 28, 84, 100, 8); ctx.stroke();
    text(ctx, focus.name, x + 112, y + 40, 21, '#fff', 'left', 800);
    const sub = focus.cls === 'captain' ? '★ BOSS · rallies his cult'
      : focus.side === 'enemy' ? `${c.name} · ENEMY` : `${c.name} · Lv ${focus.level}`;
    text(ctx, sub, x + 112, y + 62, 14.5, c.accent, 'left', 700);
    const bw = 220, bx = x + 112, by = y + 74;
    ctx.fillStyle = '#17161f'; rr(ctx, bx, by, bw, 17, 4); ctx.fill();
    const frac = Math.max(0, focus.hp / focus.maxhp);
    ctx.fillStyle = hpColor(focus.side, frac);
    if (frac > 0) { rr(ctx, bx + 1.5, by + 1.5, (bw - 3) * frac, 14, 3); ctx.fill(); }
    text(ctx, `HP ${Math.max(0, focus.hp)} / ${focus.maxhp}`, bx + bw / 2, by + 9, 13.5, '#fff', 'center', 800);
    statLine(ctx, x + 112, y + 106, 'ATK / DEF', `${focus.atk}${focus.rally ? '+' + focus.rally : ''} / ${focus.def}${focus.shieldWall ? '+4' : ''}`);
    statLine(ctx, x + 282, y + 106, 'MOVE', `${focus.move}`);
    statLine(ctx, x + 112, y + 126, 'RANGE', focus.rmin === focus.rmax ? `${focus.rmin}` : `${focus.rmin}-${focus.rmax}`);
    statLine(ctx, x + 282, y + 126, 'INIT', `${focus.init}`);
    if (focus.side === 'hero') text(ctx, `XP ${focus.xp}`, x + w - 16, y + 40, 14, '#9fd8ff', 'right', 700);
  }
  y += 146;

  // forecast / ability / terrain info box
  const infoH = 180;
  panelBox(ctx, x, y, w, infoH, G.forecastInfo ? 'DAMAGE FORECAST'
    : G.aoeResult ? 'FIREBALL RESULT' : G.mode === 'aoe' ? 'FIREBALL TARGETING' : 'BATTLE INFO');
  let iy = y + 40;
  if (G.forecastInfo) {
    const { att, def, f } = G.forecastInfo;
    text(ctx, `${att.name} → ${def.name}`, x + 14, iy, 17, '#fff', 'left', 800);
    iy += 24;
    if (def.cls === 'captain') {
      // labelled boss HP bar with the forecast damage slice marked in yellow
      text(ctx, '★ ASH CAPTAIN · BOSS', x + 14, iy, 14.5, '#ffd75e', 'left', 900);
      text(ctx, `HP ${def.hp} → ${Math.max(0, def.hp - f.dmg)} if it hits`, x + w - 14, iy, 14, '#ffd9a8', 'right', 700);
      iy += 15;
      const bbw = w - 28, bbx = x + 14;
      ctx.fillStyle = '#17161f'; rr(ctx, bbx, iy, bbw, 15, 4); ctx.fill();
      const frac = Math.max(0, def.hp / def.maxhp);
      ctx.fillStyle = hpColor('enemy', frac);
      if (frac > 0) { rr(ctx, bbx + 1.5, iy + 1.5, (bbw - 3) * frac, 12, 3); ctx.fill(); }
      const sliceFrom = (Math.max(0, def.hp - f.dmg) / def.maxhp) * (bbw - 3);
      ctx.fillStyle = 'rgba(255,240,150,0.95)';
      ctx.fillRect(bbx + 1.5 + sliceFrom, iy + 1.5, Math.max(2, (bbw - 3) * frac - sliceFrom), 12);
      text(ctx, `${def.hp} / ${def.maxhp}`, bbx + bbw / 2, iy + 8, 12.5, '#fff', 'center', 900);
      iy += 27;
    }
    text(ctx, `Hit ${f.hit}%`, x + 14, iy, 20, f.hit >= 70 ? '#7de08a' : f.hit >= 45 ? '#ffd75e' : '#ff8a76', 'left', 900);
    text(ctx, `Damage ${f.dmg}`, x + 130, iy, 20, '#ffb03a', 'left', 900);
    text(ctx, `Crit ${f.crit}%`, x + 292, iy, 16, '#c9a7ff', 'left', 800);
    iy += 23;
    if (def.cls !== 'captain') {
      if (f.dmg >= def.hp) {
        text(ctx, `☠ Lethal if it hits (${def.hp} HP left) · on ${f.defTerrain.toLowerCase()}`, x + 14, iy, 14.5, '#ff8a76', 'left', 800);
      } else {
        text(ctx, `Target HP ${def.hp} → ${Math.max(0, def.hp - f.dmg)} if it hits · standing on ${f.defTerrain.toLowerCase()}`, x + 14, iy, 14.5, '#e0d2ac', 'left', 600);
      }
      iy += 20;
    }
    for (const mod of f.mods.slice(0, def.cls === 'captain' ? 2 : 3)) {
      text(ctx, '· ' + mod, x + 14, iy, 14, '#e0d2ac', 'left', 600);
      iy += 18;
    }
    if (f.counter) {
      text(ctx, `Counter: ${def.name} strikes back — ${f.counter.hit}% for ${f.counter.dmg}`, x + 14, iy + 2, 14.5, '#ff9db4', 'left', 700);
    } else {
      text(ctx, 'No counterattack (out of their range)', x + 14, iy + 2, 14.5, '#8fd89a', 'left', 600);
    }
    if (iy + 24 < y + infoH - 8) {
      text(ctx, 'Click the enemy again to attack', x + 14, y + infoH - 16, 13.5, '#c6bde4', 'left', 600);
    }
  } else if (G.aoeResult) {
    const r = G.aoeResult;
    text(ctx, `🔥 Fireball hit ${r.foes} ${r.foes === 1 ? 'enemy' : 'enemies'} — ${r.total} total damage`,
      x + 14, iy, 16.5, '#ffb03a', 'left', 900);
    iy += 27;
    for (const h of r.hits.slice(0, 5)) {
      text(ctx, `🔥 ${h.unit.name}: −${h.dmg} HP  (${h.before} → ${h.after}${h.killed ? '  ☠ SLAIN' : ''})`,
        x + 14, iy, 15.5, h.unit.side === 'enemy' ? '#ffd9a8' : '#ff8a76', 'left', 700);
      iy += 23;
    }
    if (iy + 8 < y + infoH - 8) {
      text(ctx, '3×3 area · cannot miss · cover ignored', x + 14, y + infoH - 16, 13.5, '#c6bde4', 'left', 600);
    }
  } else if (G.mode === 'aoe') {
    const targets = G.aoeTargets || [];
    text(ctx, 'Fireball — 3×3 area, cannot miss', x + 14, iy, 16.5, '#ffb03a', 'left', 800);
    iy += 26;
    if (!targets.length) text(ctx, 'Aim at a cluster of enemies…', x + 14, iy, 15, '#e0d2ac', 'left', 600);
    for (const t of targets.slice(0, 5)) {
      text(ctx, `🔥 ${t.unit.name}: ${t.dmg} damage${t.dmg >= t.unit.hp ? '  ☠ LETHAL' : ` (${t.unit.hp} HP)`}`,
        x + 14, iy, 15.5, t.unit.side === 'enemy' ? '#ffd9a8' : '#ff8a76', 'left', 700);
      iy += 23;
    }
    text(ctx, 'Click to cast · Esc to cancel', x + 14, y + infoH - 16, 13.5, '#c6bde4', 'left', 600);
  } else {
    const lines = G.infoLines && G.infoLines.length ? G.infoLines : [
      'Blue tiles: where the active hero can move.',
      'Red corners: tiles they can strike from there.',
      'Hover an enemy for the damage forecast.',
      'Forest and ruins give cover; walls block shots.',
      'Hills extend bow and spell range by 1.',
    ];
    for (const line of lines.slice(0, 6)) {
      iy = wrap(ctx, line, x + 14, iy, w - 28, 15, '#e8e0cc', 21, 600);
      iy += 3;
    }
    if (G.hoverTerrain) {
      text(ctx, `▸ ${G.hoverTerrain.name}: ${G.hoverTerrain.blurb}`, x + 14, y + infoH - 16, 13, '#9fd8ff', 'left', 600);
    }
  }
  y += infoH + 10;

  // action buttons
  const buttons = G.actionButtons || [];
  const bw2 = (w - 10) / 2;
  buttons.forEach((b, i) => {
    const bx = x + (i % 2) * (bw2 + 10);
    const by = y + Math.floor(i / 2) * 45;
    ctx.fillStyle = b.disabled ? '#26242f' : b.primary ? '#a34a1c' : '#33304a';
    rr(ctx, bx, by, bw2, 40, 8); ctx.fill();
    ctx.strokeStyle = b.disabled ? 'rgba(255,255,255,0.12)' : b.primary ? '#ffb03a' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.8;
    rr(ctx, bx, by, bw2, 40, 8); ctx.stroke();
    text(ctx, b.label, bx + bw2 / 2, by + 20, 16, b.disabled ? '#9a92b4' : '#fff', 'center', 800);
    if (!b.disabled) G.buttons.push({ id: b.id, x: bx, y: by, w: bw2, h: 40 });
  });
  y += Math.ceil(Math.max(1, buttons.length) / 2) * 45 + 4;

  // combat log: entries wrap onto a second line instead of truncating, and
  // we show as many of the most recent wrapped lines as the box can hold
  const logH = BOARD_Y + ROWS * TILE - y;
  panelBox(ctx, x, y, w, logH, 'COMBAT LOG');
  const lineH = 17.5, maxLines = Math.max(1, Math.floor((logH - 40) / lineH));
  ctx.font = `600 13.5px ${FONT}`;
  const wrapped = [];
  for (const entry of G.log) {
    const words = entry.msg.split(' ');
    let line = '';
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > w - 28 && line) {
        wrapped.push({ msg: line, color: entry.color });
        line = '   ' + word; // hanging indent for the wrapped tail
      } else line = test;
    }
    if (line) wrapped.push({ msg: line, color: entry.color });
  }
  wrapped.slice(-maxLines).forEach((entry, i) => {
    text(ctx, entry.msg, x + 14, y + 36 + i * lineH, 13.5, entry.color || '#e8e0cc', 'left', 600);
  });
}

// ---------------------------------------------------------------- screens
function bigButton(ctx, G, id, cx, cy, w, label, primary = true) {
  const x = cx - w / 2, y = cy - 26;
  ctx.fillStyle = primary ? '#a34a1c' : '#33304a';
  rr(ctx, x, y, w, 52, 10); ctx.fill();
  ctx.strokeStyle = primary ? '#ffb03a' : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2.2;
  rr(ctx, x, y, w, 52, 10); ctx.stroke();
  text(ctx, label, cx, cy + 1, 20, '#fff', 'center', 800);
  G.buttons.push({ id, x, y, w, h: 52 });
}

function dim(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(14,13,20,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function campaignPath(ctx, G, cx, cy) {
  // three nodes on a winding road: ford → ruins → keep
  const nodes = [[cx - 260, cy + 26], [cx, cy - 30], [cx + 260, cy + 26]];
  ctx.strokeStyle = 'rgba(220,190,130,0.75)';
  ctx.lineWidth = 5;
  ctx.setLineDash([10, 9]);
  ctx.beginPath();
  ctx.moveTo(nodes[0][0], nodes[0][1]);
  ctx.quadraticCurveTo(cx - 130, cy - 56, nodes[1][0], nodes[1][1]);
  ctx.quadraticCurveTo(cx + 130, cy - 56, nodes[2][0], nodes[2][1]);
  ctx.stroke();
  ctx.setLineDash([]);
  const labels = ['Ashen Ford', 'Pinewatch Ruins', 'Ember Keep'];
  const icons = ['🌉', '🏛', '🏰'];
  nodes.forEach(([nx, ny], i) => {
    const progress = G.screen === 'victory' ? G.battleIdx + 1 : G.battleIdx;
    const done = i < progress || G.screen === 'campaignVictory';
    const current = i === progress && G.screen !== 'campaignVictory';
    ctx.beginPath(); ctx.arc(nx, ny, current ? 34 : 28, 0, 7);
    ctx.fillStyle = done ? '#3f7d46' : current ? '#a34a1c' : '#3a3748';
    ctx.fill();
    ctx.strokeStyle = current ? '#ffd75e' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = current ? 3.4 : 2;
    ctx.stroke();
    text(ctx, done ? '✓' : icons[i], nx, ny + 1, 26, '#fff', 'center', 800);
    text(ctx, labels[i], nx, ny + 52, 16, current ? '#ffd75e' : '#d8d2c2', 'center', 700);
  });
}

function drawTitle(ctx, G) {
  // painted backdrop: dusk sky, ember hills, the banner company silhouetted
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2a2138');
  sky.addColorStop(0.55, '#6e3527');
  sky.addColorStop(1, '#c46a30');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath(); ctx.arc(1010, 150, 58, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,180,90,0.35)';
  ctx.beginPath(); ctx.arc(1010, 150, 92, 0, 7); ctx.fill();
  ctx.fillStyle = '#3c2c33';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.quadraticCurveTo(300, 400, 620, 500);
  ctx.quadraticCurveTo(950, 590, 1280, 470);
  ctx.lineTo(1280, 720); ctx.lineTo(0, 720);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#241c26';
  ctx.beginPath();
  ctx.moveTo(0, 610);
  ctx.quadraticCurveTo(420, 530, 820, 600);
  ctx.quadraticCurveTo(1080, 645, 1280, 590);
  ctx.lineTo(1280, 720); ctx.lineTo(0, 720);
  ctx.closePath(); ctx.fill();
  // drifting embers
  for (let i = 0; i < 46; i++) {
    const ex = (hash(i, 7) * W + G.time * (12 + hash(i, 8) * 22)) % W;
    const ey = H - ((hash(i, 9) * H + G.time * (16 + hash(i, 10) * 26)) % H);
    ctx.fillStyle = `rgba(255,${150 + Math.floor(hash(i, 11) * 80)},60,${0.35 + hash(i, 12) * 0.5})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.6 + hash(i, 13) * 2.2, 0, 7); ctx.fill();
  }
  text(ctx, 'EMBER BANNER', W / 2, 128, 84, '#ffd75e', 'center', 800, SERIF);
  text(ctx, 'T A C T I C S', W / 2, 196, 34, '#f2ead8', 'center', 700, SERIF);
  text(ctx, 'Five heroes. Three battles. One vale to take back from the ash.', W / 2, 248, 20, '#f0dcc0', 'center', 600);
  // the company, lined up
  const heroes = ['knight', 'ranger', 'pyro', 'cleric', 'rogue'];
  heroes.forEach((cls, i) => {
    const fake = { cls, side: 'hero', face: { x: 1, y: 0 }, id: i + 1 };
    ctx.beginPath();
    ctx.ellipse(W / 2 - 320 + i * 160, 472, 52, 14, 0, 0, 7);
    ctx.fillStyle = 'rgba(64,140,255,0.35)';
    ctx.fill();
    drawFigure(ctx, fake, W / 2 - 320 + i * 160, 420, 2.1, G.time);
    text(ctx, CLASSES[cls].name, W / 2 - 320 + i * 160, 502, 17, '#fff', 'center', 700);
  });
  bigButton(ctx, G, 'start', W / 2, 572, 340, '⚔  Start Campaign');
  text(ctx, 'Mouse or keyboard · Arrows/WASD cursor · Enter confirm · Esc cancel · Tab next hero · Space wait',
    W / 2, 640, 15.5, '#d8cbb2', 'center', 600);
  text(ctx, 'Initiative turn order · damage forecasts · terrain cover · enemy intent shown on the board',
    W / 2, 668, 15.5, '#d8c8a8', 'center', 600);
}

function drawBriefing(ctx, G) {
  dim(ctx, 0.55);
  const battle = BATTLES[G.battleIdx];
  const bx = 240, by = 96, bw = 800, bh = 500;
  ctx.fillStyle = 'rgba(28,26,36,0.97)';
  rr(ctx, bx, by, bw, bh, 16); ctx.fill();
  ctx.strokeStyle = '#ffb03a'; ctx.lineWidth = 2.4;
  rr(ctx, bx, by, bw, bh, 16); ctx.stroke();
  text(ctx, battle.title, W / 2, by + 48, 36, '#ffd75e', 'center', 800, SERIF);
  text(ctx, `Objective: ${battle.objective}`, W / 2, by + 92, 19, '#ffb03a', 'center', 700);
  wrap(ctx, battle.intro, bx + 70, by + 132, bw - 140, 18, '#e8e0cc', 27, 500);
  campaignPath(ctx, G, W / 2, by + 300);
  // party status strip
  G.heroes.forEach((h, i) => {
    const cx = W / 2 - 288 + i * 144;
    drawFigure(ctx, { ...h, face: { x: 1, y: 0 } }, cx, by + 390, 1.05, G.time);
    text(ctx, h.name.split(' ').pop(), cx, by + 430, 14.5, '#fff', 'center', 700);
    text(ctx, `Lv ${h.level} · ${h.hp}/${h.maxhp} HP`, cx, by + 450, 13, '#9fd8ff', 'center', 600);
  });
  bigButton(ctx, G, 'begin', W / 2, by + bh - 8, 320, 'To Battle →');
}

function drawVictory(ctx, G) {
  dim(ctx, 0.5);
  const bx = 190, by = 84, bw = 900, bh = 552;
  ctx.fillStyle = 'rgba(28,26,36,0.97)';
  rr(ctx, bx, by, bw, bh, 16); ctx.fill();
  ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2.6;
  rr(ctx, bx, by, bw, bh, 16); ctx.stroke();
  text(ctx, '🏆 VICTORY!', W / 2, by + 46, 42, '#ffd75e', 'center', 800, SERIF);
  text(ctx, G.victoryLine || 'The banner flies again.', W / 2, by + 88, 18, '#e8e0cc', 'center', 600);
  // battle stats pill: rounds, foes felled, heroes still standing
  const standing = G.heroes.filter((h) => !h.dead).length;
  const statsLine = `Rounds ${G.round}    ·    Enemies defeated ${G.stats.kills}    ·    Heroes standing ${standing}/5`;
  ctx.font = `800 16px ${FONT}`;
  const statsW = ctx.measureText(statsLine).width + 44;
  ctx.fillStyle = 'rgba(255,183,90,0.14)';
  rr(ctx, W / 2 - statsW / 2, by + 104, statsW, 30, 15); ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,90,0.55)'; ctx.lineWidth = 1.6;
  rr(ctx, W / 2 - statsW / 2, by + 104, statsW, 30, 15); ctx.stroke();
  text(ctx, statsLine, W / 2, by + 120, 16, '#ffd9a8', 'center', 800);
  campaignPath(ctx, G, W / 2, by + 200);
  const hero = G.levelUpHero;
  if (hero) {
    drawFigure(ctx, { ...hero, face: { x: 1, y: 0 } }, W / 2 - 340, by + 314, 1.5, G.time);
    text(ctx, `${hero.name} reaches Level ${hero.level}!`, W / 2 + 30, by + 284, 24, '#fff', 'center', 800);
    text(ctx, 'Choose one upgrade:', W / 2 + 30, by + 314, 17, '#ffb03a', 'center', 700);
    (G.upgradeChoices || []).forEach((up, i) => {
      const cx = W / 2 - 280 + i * 280;
      const cy = by + 418;
      ctx.fillStyle = '#33304a';
      rr(ctx, cx - 128, cy - 62, 256, 124, 12); ctx.fill();
      ctx.strokeStyle = '#ffb03a'; ctx.lineWidth = 2.2;
      rr(ctx, cx - 128, cy - 62, 256, 124, 12); ctx.stroke();
      text(ctx, ['①', '②', '③'][i], cx, cy - 36, 22, '#ffd75e', 'center', 800);
      text(ctx, up.name, cx, cy - 6, 21, '#fff', 'center', 800);
      wrap(ctx, up.blurb, cx - 108, cy + 24, 216, 14.5, '#cbbf9e', 20, 600);
      G.buttons.push({ id: 'upgrade' + i, x: cx - 128, y: cy - 62, w: 256, h: 124 });
    });
    text(ctx, `(${G.levelUpQueue.length + 1} hero${G.levelUpQueue.length ? 'es' : ''} to level up)`,
      W / 2, by + bh - 26, 14, '#c6bde4', 'center', 600);
  } else {
    bigButton(ctx, G, 'continue', W / 2, by + bh - 70, 360,
      G.battleIdx >= BATTLES.length - 1 ? 'Claim the Vale 🏰' : 'Next Battle →');
  }
}

function drawDefeat(ctx, G) {
  dim(ctx, 0.66);
  text(ctx, '☠ THE BANNER FALLS', W / 2, 250, 52, '#ff8a76', 'center', 800, SERIF);
  text(ctx, G.defeatLine || 'The company is scattered to the ash…', W / 2, 308, 20, '#e8e0cc', 'center', 600);
  text(ctx, 'Tip: hold forest and forts, focus wounded foes, and watch the red intent markers.', W / 2, 348, 16.5, '#cbbf9e', 'center', 600);
  bigButton(ctx, G, 'retry', W / 2, 430, 340, '↻ Retry Battle');
  bigButton(ctx, G, 'restart', W / 2, 505, 340, 'Restart Campaign', false);
}

function drawCampaignVictory(ctx, G) {
  dim(ctx, 0.55);
  text(ctx, '🏰 THE VALE IS YOURS', W / 2, 210, 56, '#ffd75e', 'center', 800, SERIF);
  text(ctx, 'The Ash Captain is fallen and the Ember Banner flies over the keep once more.', W / 2, 272, 20, '#f2ead8', 'center', 600);
  campaignPath(ctx, G, W / 2, 380);
  const s = G.stats;
  text(ctx, `Battles won 3/3 · Rounds fought ${s.rounds} · Foes felled ${s.kills} · Heroes standing ${G.heroes.filter((h) => !h.dead).length}/5`,
    W / 2, 500, 18, '#ffb03a', 'center', 700);
  bigButton(ctx, G, 'restart', W / 2, 580, 360, '↻ Play Again');
}

// ------------------------------------------------------------------- main
export function draw(ctx, G) {
  G.buttons = [];
  ctx.fillStyle = '#17161f';
  ctx.fillRect(0, 0, W, H);
  if (G.screen === 'title') { drawTitle(ctx, G); return; }

  ctx.save();
  if (G.shake > 0) {
    const m = G.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  // board frame + terrain
  ctx.fillStyle = '#241f18';
  rr(ctx, BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12, 10); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, G, x, y);
  drawOverlays(ctx, G);
  drawBlastBase(ctx, G); // flames/scorch under the figures
  const sorted = [...G.units].sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, G, u);
  drawBlastTop(ctx, G); // shockwave + sparks over them, kept translucent
  for (const u of sorted) drawUnitTags(ctx, G, u); // HP bars/chips above the fire
  if (G.battleIdx === 2 && G.screen === 'battle') {
    // ash embers drifting across the keep gate
    for (let i = 0; i < 34; i++) {
      const ex = BOARD_X + ((hash(i, 41) * COLS * TILE + G.time * (14 + hash(i, 42) * 20)) % (COLS * TILE));
      const ey = BOARD_Y + ROWS * TILE - ((hash(i, 43) * ROWS * TILE + G.time * (10 + hash(i, 44) * 18)) % (ROWS * TILE));
      ctx.fillStyle = `rgba(255,${150 + Math.floor(hash(i, 45) * 70)},60,${0.3 + hash(i, 46) * 0.45})`;
      ctx.beginPath(); ctx.arc(ex, ey, 1.5 + hash(i, 47) * 1.8, 0, 7); ctx.fill();
    }
  }
  // projectiles
  for (const p of G.projectiles) {
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r || 3.4, 0, 7); ctx.fill();
  }
  // floating combat text, dark-outlined so numbers read over fire and figures
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = `900 ${f.size || 21}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(24,14,8,0.92)';
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.strokeText(f.msg, f.x, f.y);
    text(ctx, f.msg, f.x, f.y, f.size || 21, f.color, 'center', 900);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  drawTopBar(ctx, G);
  drawPanel(ctx, G);
  // help line under the board
  text(ctx, 'Click blue tile to move · hover enemy for forecast, click to attack · Q ability · Space wait · Esc cancel',
    BOARD_X + (COLS * TILE) / 2, BOARD_Y + ROWS * TILE + 30, 15, '#c6bde4', 'center', 600);
  // turn banner
  if (G.banner && G.banner.life > 0 && G.screen === 'battle') {
    const a = Math.min(1, G.banner.life * 2);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(20,18,28,0.88)';
    rr(ctx, W / 2 - 300, 96, 600, 58, 12); ctx.fill();
    ctx.strokeStyle = G.banner.color || '#ffd75e';
    ctx.lineWidth = 2.4;
    rr(ctx, W / 2 - 300, 96, 600, 58, 12); ctx.stroke();
    text(ctx, G.banner.msg, W / 2, 126, 26, '#fff', 'center', 800, SERIF);
    ctx.globalAlpha = 1;
  }
  if (G.screen === 'briefing') drawBriefing(ctx, G);
  else if (G.screen === 'victory') drawVictory(ctx, G);
  else if (G.screen === 'defeat') drawDefeat(ctx, G);
  else if (G.screen === 'campaignVictory') drawCampaignVictory(ctx, G);
}

export { terrainAt };
