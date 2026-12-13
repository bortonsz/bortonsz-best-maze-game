// Canvas renderer: a lantern-lit top-down labyrinth. Stone walls with
// bevelled caps, a warm pool of lantern light over explored stone, fog
// beyond it, a minimap that fills as you walk, and a golden beacon that
// always marks the way out.
import { TILE, LEVELS, fmtTime, grade } from './world.js';
import { hash2, clamp, lerp } from './random.js';
import { isMuted } from './audio.js';

const INK = '#0a0e1a';
const GOLD = '#ffd76a';
const PARCH = '#f3e5c3';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  const dctx = dark.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  let camX = 0, camY = 0, camInit = false;
  const buttons = [];

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    dark.width = canvas.width; dark.height = canvas.height;
  }
  resize();
  window.addEventListener('resize', resize);

  // World (cell units) -> screen px, given the camera centre in cells.
  function view(game) {
    const zoom = clamp(Math.min(W, H) / 640, 0.72, 1.25);
    const tile = TILE * zoom;
    const p = game.level.player;
    if (!camInit) { camX = p.x; camY = p.y; camInit = true; }
    camX = lerp(camX, p.x, 0.12);
    camY = lerp(camY, p.y, 0.12);
    const shakeX = game.shake ? (Math.random() - 0.5) * game.shake * 14 : 0;
    const shakeY = game.shake ? (Math.random() - 0.5) * game.shake * 14 : 0;
    return {
      tile, zoom,
      ox: W / 2 - camX * tile + shakeX,
      oy: H / 2 - camY * tile + shakeY,
    };
  }
  const sx = (v, x) => v.ox + x * v.tile;
  const sy = (v, y) => v.oy + y * v.tile;

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function button(id, x, y, w, h, label, mouse, primary = false) {
    const hover = mouse && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    buttons.push({ id, x, y, w, h });
    ctx.save();
    roundRect(x, y, w, h, 12);
    ctx.fillStyle = primary ? (hover ? '#ffdf8e' : GOLD) : (hover ? 'rgba(243,229,195,0.22)' : 'rgba(20,26,44,0.85)');
    ctx.fill();
    ctx.strokeStyle = primary ? '#a97e2f' : 'rgba(255,215,106,0.55)';
    ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = primary ? '#3a2a08' : PARCH;
    ctx.font = `600 ${Math.round(h * 0.38)}px Georgia, 'Times New Roman', serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
    return hover;
  }

  function drawFloorAndWalls(game, v) {
    const { maze } = game.level;
    const x0 = Math.max(0, Math.floor(-v.ox / v.tile) - 1);
    const x1 = Math.min(maze.cols - 1, Math.ceil((W - v.ox) / v.tile) + 1);
    const y0 = Math.max(0, Math.floor(-v.oy / v.tile) - 1);
    const y1 = Math.min(maze.rows - 1, Math.ceil((H - v.oy) / v.tile) + 1);

    // Stone floor: chequered slabs, cracks and moss seeded per cell.
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = sx(v, x), py = sy(v, y), t = v.tile;
        const h = hash2(x, y, game.seed + game.levelIndex);
        ctx.fillStyle = (x + y) % 2 ? '#1c2438' : '#212b42';
        ctx.fillRect(px, py, t + 1, t + 1);
        ctx.strokeStyle = 'rgba(6,8,16,0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
        if (h < 0.16) { // crack
          ctx.strokeStyle = 'rgba(8,10,20,0.7)';
          ctx.beginPath();
          let cx = px + t * (0.2 + h), cy = py + t * 0.15;
          ctx.moveTo(cx, cy);
          for (let i = 0; i < 4; i++) { cx += (hash2(x, y, i) - 0.5) * t * 0.4; cy += t * 0.2; ctx.lineTo(cx, cy); }
          ctx.stroke();
        } else if (h > 0.9) { // moss
          ctx.fillStyle = 'rgba(64,120,84,0.35)';
          for (let i = 0; i < 5; i++) {
            ctx.beginPath();
            ctx.arc(px + t * hash2(x, i, 3), py + t * hash2(y, i, 5), t * 0.07, 0, 6.29);
            ctx.fill();
          }
        } else if (h > 0.8) { // faint rune ring
          ctx.strokeStyle = 'rgba(255,215,106,0.13)';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(px + t / 2, py + t / 2, t * 0.26, 0, 6.29); ctx.stroke();
          ctx.beginPath(); ctx.arc(px + t / 2, py + t / 2, t * 0.17, 0, 6.29); ctx.stroke();
        }
      }
    }

    // Entrance marker.
    ctx.save();
    ctx.fillStyle = 'rgba(125,232,255,0.16)';
    ctx.beginPath(); ctx.arc(sx(v, 0.5), sy(v, 0.5), v.tile * 0.34, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(190,240,255,0.8)';
    ctx.font = `${Math.round(v.tile * 0.3)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('IN', sx(v, 0.5), sy(v, 0.5));
    ctx.restore();

    // Walls: shadowed base, stone body, lit cap.
    const wt = v.tile * 0.17;
    const seg = (x, y, horizontal) => {
      const px = sx(v, x), py = sy(v, y), t = v.tile;
      ctx.fillStyle = 'rgba(3,5,12,0.55)';
      if (horizontal) ctx.fillRect(px - wt / 2, py - wt / 2 + wt * 0.55, t + wt, wt);
      else ctx.fillRect(px - wt / 2, py - wt / 2 + wt * 0.55, wt, t + wt);
      const grad = horizontal
        ? ctx.createLinearGradient(0, py - wt / 2, 0, py + wt / 2)
        : ctx.createLinearGradient(px - wt / 2, 0, px + wt / 2, 0);
      grad.addColorStop(0, '#4a5a7d');
      grad.addColorStop(0.45, '#39496a');
      grad.addColorStop(1, '#232f49');
      ctx.fillStyle = grad;
      if (horizontal) ctx.fillRect(px - wt / 2, py - wt / 2, t + wt, wt);
      else ctx.fillRect(px - wt / 2, py - wt / 2, wt, t + wt);
      ctx.fillStyle = 'rgba(214,228,255,0.28)';
      if (horizontal) ctx.fillRect(px - wt / 2, py - wt / 2, t + wt, Math.max(2, wt * 0.22));
      else ctx.fillRect(px - wt / 2, py - wt / 2, Math.max(2, wt * 0.22), t + wt);
    };
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = maze.at(x, y);
        if (c.n) seg(x, y, true);
        if (c.w) seg(x, y, false);
        if (y === maze.rows - 1 && c.s) seg(x, y + 1, true);
        if (x === maze.cols - 1 && c.e) seg(x + 1, y, false);
      }
    }
    // Corner pillars where walls meet.
    ctx.fillStyle = '#52648a';
    for (let y = y0; y <= y1 + 1; y++) {
      for (let x = x0; x <= x1 + 1; x++) {
        ctx.beginPath();
        ctx.arc(sx(v, x), sy(v, y), wt * 0.62, 0, 6.29);
        ctx.fill();
      }
    }
  }

  function glow(x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', String(alpha)));
    g.addColorStop(1, color.replace('A', '0'));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  }

  function drawItems(game, v) {
    const { level } = game;
    const t = v.tile, clock = game.clock;

    // Click-to-move path: dotted golden trail.
    if (level.path.length) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,215,106,0.75)';
      level.path.forEach((c, i) => {
        const pulse = 0.5 + 0.5 * Math.sin(clock * 6 - i * 0.7);
        ctx.beginPath();
        ctx.arc(sx(v, c.x + 0.5), sy(v, c.y + 0.5), t * (0.05 + pulse * 0.035), 0, 6.29);
        ctx.fill();
      });
      ctx.restore();
    }

    for (const torch of level.torches) {
      const px = sx(v, torch.x), py = sy(v, torch.y);
      glow(px, py, t * 1.5, 'rgba(255,150,60,A)', 0.34);
      ctx.fillStyle = '#5a3d22';
      ctx.fillRect(px - 2, py, 4, t * 0.3);
      const flick = Math.sin(clock * 11 + torch.phase) * t * 0.03;
      ctx.fillStyle = '#ffb35c';
      ctx.beginPath();
      ctx.ellipse(px + flick, py - t * 0.12, t * 0.09, t * 0.17, flick * 0.04, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath();
      ctx.ellipse(px + flick, py - t * 0.08, t * 0.045, t * 0.09, 0, 0, 6.29);
      ctx.fill();
    }

    for (const gem of level.gems) {
      if (gem.got) continue;
      const bob = Math.sin(clock * 2.6 + gem.phase) * t * 0.05;
      const px = sx(v, gem.x), py = sy(v, gem.y) + bob;
      glow(px, py, t * 0.55, 'rgba(125,232,255,A)', 0.4);
      ctx.fillStyle = '#7de8ff';
      ctx.beginPath();
      ctx.moveTo(px, py - t * 0.2); ctx.lineTo(px + t * 0.14, py - t * 0.02);
      ctx.lineTo(px, py + t * 0.22); ctx.lineTo(px - t * 0.14, py - t * 0.02);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(px, py - t * 0.2); ctx.lineTo(px + t * 0.14, py - t * 0.02); ctx.lineTo(px, py - t * 0.02);
      ctx.closePath(); ctx.fill();
    }

    for (const oil of level.oils) {
      if (oil.got) continue;
      const px = sx(v, oil.x), py = sy(v, oil.y);
      glow(px, py, t * 0.5, 'rgba(255,179,92,A)', 0.35);
      ctx.fillStyle = '#c97b2d';
      roundRect(px - t * 0.11, py - t * 0.05, t * 0.22, t * 0.26, t * 0.06); ctx.fill();
      ctx.fillStyle = '#8a5420';
      ctx.fillRect(px - t * 0.05, py - t * 0.16, t * 0.1, t * 0.12);
      ctx.fillStyle = 'rgba(255,233,163,0.9)';
      ctx.beginPath(); ctx.arc(px, py + t * 0.08, t * 0.05, 0, 6.29); ctx.fill();
    }

    if (!level.key.got) {
      const bob = Math.sin(clock * 2.2) * t * 0.05;
      const px = sx(v, level.key.x), py = sy(v, level.key.y) + bob;
      glow(px, py, t * 0.85, 'rgba(255,215,106,A)', 0.55);
      ctx.save();
      ctx.translate(px, py); ctx.rotate(-0.6);
      ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(3, t * 0.07); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-t * 0.16, 0, t * 0.13, 0, 6.29); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-t * 0.04, 0); ctx.lineTo(t * 0.3, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(t * 0.18, 0); ctx.lineTo(t * 0.18, t * 0.13); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(t * 0.3, 0); ctx.lineTo(t * 0.3, t * 0.16); ctx.stroke();
      ctx.restore();
    }

    drawGate(game, v);
  }

  function drawGate(game, v) {
    const { level } = game;
    const t = v.tile, clock = game.clock;
    const px = sx(v, level.exit.x + 0.5), py = sy(v, level.exit.y + 0.5);
    const open = level.gateOpen;
    glow(px, py, t * (1.6 + open), 'rgba(255,205,90,A)', 0.4 + open * 0.35);
    // Portal light behind the bars.
    const pg = ctx.createRadialGradient(px, py, 0, px, py, t * 0.52);
    pg.addColorStop(0, open > 0.5 ? '#fff6d8' : '#8a6d2f');
    pg.addColorStop(1, 'rgba(90,64,20,0.15)');
    ctx.fillStyle = pg;
    roundRect(px - t * 0.4, py - t * 0.46, t * 0.8, t * 0.92, t * 0.36); ctx.fill();
    // Arch.
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = Math.max(3, t * 0.09);
    ctx.beginPath();
    ctx.moveTo(px - t * 0.42, py + t * 0.46);
    ctx.lineTo(px - t * 0.42, py - t * 0.1);
    ctx.arc(px, py - t * 0.1, t * 0.42, Math.PI, 0);
    ctx.lineTo(px + t * 0.42, py + t * 0.46);
    ctx.stroke();
    // Bars slide up as the gate opens.
    ctx.strokeStyle = 'rgba(60,44,16,0.95)'; ctx.lineWidth = Math.max(2.5, t * 0.055);
    for (let i = -2; i <= 2; i++) {
      const bx = px + i * t * 0.16;
      const top = py - t * 0.42 + open * t * 0.78;
      ctx.beginPath(); ctx.moveTo(bx, Math.max(top, py - t * 0.42)); ctx.lineTo(bx, py + t * 0.44); ctx.stroke();
    }
    if (!level.hasKey) {
      // Padlock.
      ctx.fillStyle = GOLD;
      roundRect(px - t * 0.13, py - t * 0.02, t * 0.26, t * 0.24, t * 0.05); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(2.5, t * 0.05);
      ctx.beginPath(); ctx.arc(px, py - t * 0.04, t * 0.1, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#3a2a08';
      ctx.beginPath(); ctx.arc(px, py + t * 0.1, t * 0.045, 0, 6.29); ctx.fill();
    }
    // Beacon pillar, seen over the walls.
    const beam = ctx.createLinearGradient(0, py - t * 3.4, 0, py);
    beam.addColorStop(0, 'rgba(255,215,106,0)');
    beam.addColorStop(1, `rgba(255,215,106,${0.16 + 0.1 * Math.sin(clock * 2.4)})`);
    ctx.fillStyle = beam;
    ctx.fillRect(px - t * 0.14, py - t * 3.4, t * 0.28, t * 3.4);
  }

  function drawWisps(game, v) {
    const t = v.tile, clock = game.clock;
    for (const w of game.level.wisps) {
      const px = sx(v, w.x), py = sy(v, w.y) + Math.sin(clock * 3 + w.phase) * t * 0.06;
      glow(px, py, t * 0.95, 'rgba(150,100,255,A)', 0.42);
      ctx.fillStyle = 'rgba(88,58,160,0.92)';
      ctx.beginPath();
      ctx.arc(px, py - t * 0.08, t * 0.24, Math.PI, 0);
      for (let i = 0; i <= 4; i++) {
        const fx = px + t * 0.24 - i * t * 0.12;
        const fy = py + t * (0.3 + (i % 2 ? 0.12 : 0) + Math.sin(clock * 7 + w.phase + i) * 0.04);
        ctx.lineTo(fx, fy);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e9dcff';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(px + s * t * 0.1, py - t * 0.1, t * 0.045, t * 0.075, 0, 0, 6.29);
        ctx.fill();
      }
    }
  }

  function drawPlayer(game, v) {
    const { level } = game;
    const p = level.player, t = v.tile, clock = game.clock;
    const px = sx(v, p.x), py = sy(v, p.y);
    const blink = p.invuln > 0 && Math.floor(clock * 10) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(3,5,12,0.5)';
    ctx.beginPath(); ctx.ellipse(px, py + t * 0.3, t * 0.26, t * 0.1, 0, 0, 6.29); ctx.fill();
    const bob = Math.abs(Math.sin(p.moving)) * t * 0.045;
    const sway = Math.sin(p.moving) * t * 0.03;
    // Cloak.
    const cloak = ctx.createLinearGradient(0, py - t * 0.42, 0, py + t * 0.34);
    cloak.addColorStop(0, '#2e7d6b'); cloak.addColorStop(1, '#17453c');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(px - t * 0.24 + sway, py + t * 0.34 - bob);
    ctx.quadraticCurveTo(px - t * 0.3, py - t * 0.2, px, py - t * 0.42 - bob);
    ctx.quadraticCurveTo(px + t * 0.3, py - t * 0.2, px + t * 0.24 + sway, py + t * 0.34 - bob);
    ctx.quadraticCurveTo(px, py + t * 0.24 - bob, px - t * 0.24 + sway, py + t * 0.34 - bob);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.65)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - t * 0.24 + sway, py + t * 0.34 - bob);
    ctx.quadraticCurveTo(px, py + t * 0.24 - bob, px + t * 0.24 + sway, py + t * 0.34 - bob);
    ctx.stroke();
    // Hood and face.
    ctx.fillStyle = '#256857';
    ctx.beginPath(); ctx.arc(px, py - t * 0.3 - bob, t * 0.21, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#f2c99a';
    ctx.beginPath(); ctx.arc(px + p.face * t * 0.03, py - t * 0.27 - bob, t * 0.135, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#2a1c10';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(px + p.face * t * 0.05 + s * t * 0.055, py - t * 0.28 - bob, t * 0.02, 0, 6.29);
      ctx.fill();
    }
    // The lantern, swinging from one hand.
    const swing = Math.sin(p.moving * 0.9) * t * 0.08;
    const lx = px + p.face * t * 0.34, ly = py + t * 0.05 - bob + Math.abs(swing) * 0.4;
    ctx.strokeStyle = '#d9b45c'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(px + p.face * t * 0.18, py - t * 0.08 - bob); ctx.lineTo(lx, ly - t * 0.16); ctx.stroke();
    glow(lx, ly, t * 0.9, 'rgba(255,190,90,A)', 0.65);
    ctx.fillStyle = '#3a2a08';
    roundRect(lx - t * 0.09, ly - t * 0.14, t * 0.18, t * 0.26, t * 0.04); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    roundRect(lx - t * 0.055, ly - t * 0.09, t * 0.11, t * 0.16, t * 0.03); ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath(); ctx.arc(lx, ly, t * 0.035, 0, 6.29); ctx.fill();
    ctx.restore();
  }

  function drawDarkness(game, v) {
    const { level } = game;
    dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, W, H);
    dctx.fillStyle = 'rgba(4,6,15,0.94)';
    dctx.fillRect(0, 0, W, H);
    dctx.globalCompositeOperation = 'destination-out';

    // Explored stone stays dimly visible: the map you have earned.
    const { maze } = level;
    dctx.fillStyle = 'rgba(0,0,0,0.52)';
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (!level.explored[y * maze.cols + x]) continue;
        const px = sx(v, x), py = sy(v, y);
        if (px < -v.tile || py < -v.tile || px > W || py > H) continue;
        dctx.fillRect(px - 2, py - 2, v.tile + 4, v.tile + 4);
      }
    }
    const cut = (x, y, r, strength) => {
      const g = dctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.62, `rgba(0,0,0,${strength * 0.82})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.beginPath(); dctx.arc(x, y, r, 0, 6.29); dctx.fill();
    };
    const p = level.player;
    const oilR = 0.55 + (level.oil / 100) * 0.75;
    const flicker = 1 + Math.sin(game.clock * 9.3) * 0.018 + Math.sin(game.clock * 23.7) * 0.012;
    cut(sx(v, p.x), sy(v, p.y), v.tile * 4.6 * oilR * flicker, 1);
    for (const torch of level.torches) cut(sx(v, torch.x), sy(v, torch.y), v.tile * 2.1, 0.9);
    cut(sx(v, level.exit.x + 0.5), sy(v, level.exit.y + 0.5), v.tile * 1.7, 0.75);
    if (!level.key.got) cut(sx(v, level.key.x), sy(v, level.key.y), v.tile * 1.1, 0.6);
    for (const w of level.wisps) cut(sx(v, w.x), sy(v, w.y), v.tile * 1.25, 0.55);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(dark, 0, 0);
    ctx.restore();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Warm tint inside the lantern pool.
    glow(sx(v, p.x), sy(v, p.y), v.tile * 3.4 * oilR, 'rgba(255,176,84,A)', 0.13);
    // Vignette.
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(2,3,9,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (game.flash > 0) {
      ctx.fillStyle = `rgba(140,90,255,${game.flash * 0.28})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // Edge arrows: gold to the gate (always), silver to the key (until held).
  function edgeArrow(game, v, tx, ty, color, label) {
    const px = sx(v, tx), py = sy(v, ty);
    const margin = 54;
    if (px > margin && px < W - margin && py > margin && py < H - margin) return;
    const cx = clamp(px, margin, W - margin), cy = clamp(py, margin + 30, H - margin);
    const ang = Math.atan2(py - H / 2, px - W / 2);
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = color;
    ctx.font = '600 12px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 24);
  }

  function drawMinimap(game, x, y, w, big = false) {
    const { level } = game;
    const { maze } = level;
    const cell = w / maze.cols;
    const h = cell * maze.rows;
    ctx.save();
    roundRect(x - 8, y - 8, w + 16, h + 16 + (big ? 30 : 0), 12);
    ctx.fillStyle = 'rgba(10,14,26,0.88)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    if (big) {
      ctx.fillStyle = PARCH;
      ctx.font = '600 17px Georgia, serif';
      ctx.textAlign = 'center';
      const pct = Math.round((level.exploredCount / (maze.cols * maze.rows)) * 100);
      ctx.fillText(`${level.spec.name} — ${pct}% charted`, x + w / 2, y + h + 24);
    }
    for (let cy = 0; cy < maze.rows; cy++) {
      for (let cx = 0; cx < maze.cols; cx++) {
        if (!level.explored[cy * maze.cols + cx]) continue;
        ctx.fillStyle = 'rgba(88,108,150,0.5)';
        ctx.fillRect(x + cx * cell, y + cy * cell, cell, cell);
        const c = maze.at(cx, cy);
        ctx.strokeStyle = 'rgba(214,228,255,0.85)';
        ctx.lineWidth = Math.max(1.2, cell * 0.16);
        ctx.beginPath();
        if (c.n) { ctx.moveTo(x + cx * cell, y + cy * cell); ctx.lineTo(x + (cx + 1) * cell, y + cy * cell); }
        if (c.w) { ctx.moveTo(x + cx * cell, y + cy * cell); ctx.lineTo(x + cx * cell, y + (cy + 1) * cell); }
        if (cy === maze.rows - 1 && c.s) { ctx.moveTo(x + cx * cell, y + (cy + 1) * cell); ctx.lineTo(x + (cx + 1) * cell, y + (cy + 1) * cell); }
        if (cx === maze.cols - 1 && c.e) { ctx.moveTo(x + (cx + 1) * cell, y + cy * cell); ctx.lineTo(x + (cx + 1) * cell, y + (cy + 1) * cell); }
        ctx.stroke();
      }
    }
    const dot = (cx, cy, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x + cx * cell, y + cy * cell, r, 0, 6.29); ctx.fill();
    };
    // The gate is marked on the chart from the start: worth finding.
    dot(level.exit.x + 0.5, level.exit.y + 0.5, GOLD, clamp(cell * 0.34, 3.5, 9));
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x + (level.exit.x + 0.5) * cell, y + (level.exit.y + 0.5) * cell,
      clamp(cell * 0.5, 6, 14) + Math.sin(game.clock * 3) * 1.6, 0, 6.29); ctx.stroke();
    if (!level.key.got && level.explored[level.keyCell.y * maze.cols + level.keyCell.x]) {
      dot(level.key.x, level.key.y, '#e8eefc', clamp(cell * 0.28, 3, 8));
    }
    for (const gem of level.gems) {
      if (!gem.got && level.explored[gem.cy * maze.cols + gem.cx]) {
        dot(gem.x, gem.y, '#7de8ff', clamp(cell * 0.18, 2, 6));
      }
    }
    dot(level.player.x, level.player.y, '#5cf2b8', clamp(cell * 0.32, 3.5, 9));
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x + level.player.x * cell, y + level.player.y * cell, clamp(cell * 0.32, 3.5, 9), 0, 6.29); ctx.stroke();
    ctx.restore();
    return h;
  }

  function bar(x, y, w, frac, color, label) {
    ctx.fillStyle = 'rgba(10,14,26,0.75)';
    roundRect(x, y, w, 13, 6); ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0.01) { roundRect(x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), 9, 4); ctx.fill(); }
    ctx.fillStyle = 'rgba(243,229,195,0.95)';
    ctx.font = '600 10.5px Georgia, serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 7, y + 7);
  }

  function drawHud(game, mouse) {
    const { level } = game;
    ctx.save();
    // Top-left panel: the timed, counted run.
    roundRect(14, 14, 252, 118, 14);
    ctx.fillStyle = 'rgba(10,14,26,0.82)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.font = '700 16px Georgia, serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(level.spec.name, 28, 40);
    ctx.fillStyle = PARCH;
    ctx.font = '600 21px Georgia, serif';
    ctx.fillText(`⏱ ${fmtTime(game.time)}`, 28, 68);
    ctx.font = '600 15px Georgia, serif';
    ctx.fillText(`👣 ${game.steps} steps`, 140, 68);
    ctx.fillText(`◆ ${game.gemsGot}/${game.gemsTotal}`, 28, 92);
    ctx.fillStyle = level.hasKey ? GOLD : 'rgba(243,229,195,0.45)';
    ctx.fillText(level.hasKey ? '🗝 key held — to the gate!' : '🗝 key not found', 104, 92);
    bar(28, 102, 104, level.oil / 100, level.oil < 25 ? '#ff7a5c' : '#ffb35c', 'LANTERN OIL');
    bar(142, 102, 104, level.stamina / 100, '#5cf2b8', 'SPRINT');
    ctx.restore();

    // Minimap top-right + small buttons under it.
    const mw = clamp(W * 0.19, 150, 230);
    const mh = drawMinimap(game, W - mw - 22, 22, mw);
    const by = 22 + mh + 24;
    button('map', W - mw - 22, by, 70, 32, '🗺 Map', mouse);
    button('pause', W - mw + 56, by, 78, 32, game.paused ? '▶ Resume' : '⏸ Pause', mouse);
    button('mute', W - 92, by, 70, 32, isMuted() ? '🔇 Off' : '🔊 On', mouse);

    // Message toast.
    if (game.message && game.clock < game.messageUntil && !game.mapOpen) {
      ctx.save();
      ctx.font = '600 17px Georgia, serif';
      const tw = ctx.measureText(game.message).width + 44;
      const tx = (W - tw) / 2, ty = H - 78;
      roundRect(tx, ty, tw, 42, 21);
      ctx.fillStyle = 'rgba(10,14,26,0.88)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,215,106,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = PARCH; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(game.message, W / 2, ty + 22);
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = 'rgba(243,229,195,0.55)';
    ctx.font = '13px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD / arrows · click to walk · Shift sprint · M map · P pause', W - 18, H - 16);
    ctx.restore();
  }

  function panel(w, h) {
    const x = (W - w) / 2, y = (H - h) / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,15,0.62)';
    ctx.fillRect(0, 0, W, H);
    roundRect(x, y, w, h, 22);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(24,32,54,0.97)');
    g.addColorStop(1, 'rgba(12,17,32,0.97)');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.75)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    return { x, y };
  }

  function drawTitle(game, mouse) {
    const { x, y } = panel(Math.min(680, W - 40), Math.min(560, H - 40));
    const cx = W / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,215,106,0.85)';
    ctx.font = '600 15px Georgia, serif';
    ctx.fillText('✦  A LANTERN, A KEY, AND THREE DEPTHS OF STONE  ✦', cx, y + 52);
    ctx.fillStyle = GOLD;
    ctx.font = `700 ${Math.min(58, W * 0.07)}px Georgia, serif`;
    ctx.fillText('The Gilded Labyrinth', cx, y + 112);
    ctx.fillStyle = PARCH;
    ctx.font = '17px Georgia, serif';
    const lines = [
      'You are the keeper of the last lantern. Below the city, three',
      'depths of maze guard one gilded gate each — and every gate',
      'wants its brass key. Chart the stone as you walk: your map',
      'fills in behind you, but the fog ahead is yours to brave.',
      '',
      '🏃  WASD / arrow keys to walk · click a corridor to pathfind',
      '⚡  Shift to sprint · 🗺 M for the chart · ⏸ P to pause',
      '◆  Gems are glory · 🪔 oil keeps the light wide',
      '👻  Wisps steal five seconds a touch. Mind the clock!',
    ];
    lines.forEach((line, i) => ctx.fillText(line, cx, y + 152 + i * 27));
    if (game.best) {
      ctx.fillStyle = 'rgba(255,215,106,0.9)';
      ctx.font = '600 15px Georgia, serif';
      ctx.fillText(`Best escape: ${fmtTime(game.best.time)} · ${game.best.steps} steps · ◆ ${game.best.gems}`, cx, y + 152 + lines.length * 27 + 8);
    }
    ctx.restore();
    button('start', cx - 130, y + 462, 260, 56, '🕯  Descend', mouse, true);
    ctx.save();
    ctx.fillStyle = 'rgba(243,229,195,0.5)';
    ctx.font = '13px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('or press Enter', cx, y + 540);
    ctx.restore();
  }

  function statLines(game) {
    return [
      [`Time`, fmtTime(game.time) + (game.penalty ? `  (incl. +${game.penalty}s wisp tax)` : '')],
      [`Steps counted`, String(game.steps)],
      [`Gems`, `◆ ${game.gemsGot} / ${game.gemsTotal}`],
      [`Wisp touches`, String(game.catches)],
    ];
  }

  function drawLevelClear(game, mouse) {
    const { y } = panel(520, 430);
    const cx = W / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = GOLD;
    ctx.font = '700 40px Georgia, serif';
    ctx.fillText('Gate Opened!', cx, y + 72);
    ctx.fillStyle = PARCH;
    ctx.font = '17px Georgia, serif';
    ctx.fillText(`${LEVELS[game.levelIndex].name} is behind you.`, cx, y + 106);
    ctx.font = '600 19px Georgia, serif';
    statLines(game).forEach(([k, val], i) => {
      ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(243,229,195,0.75)';
      ctx.fillText(k, cx - 170, y + 158 + i * 36);
      ctx.textAlign = 'right'; ctx.fillStyle = PARCH;
      ctx.fillText(val, cx + 170, y + 158 + i * 36);
    });
    ctx.restore();
    button('next', cx - 140, y + 322, 280, 54, `Descend to ${LEVELS[game.levelIndex + 1].name.split('—')[0].trim()}  ↓`, mouse, true);
  }

  function drawVictory(game, mouse) {
    const { y } = panel(560, 500);
    const cx = W / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = GOLD;
    ctx.font = '700 44px Georgia, serif';
    ctx.fillText('✦ You Escaped ✦', cx, y + 74);
    ctx.fillStyle = PARCH;
    ctx.font = '17px Georgia, serif';
    ctx.fillText('Dawn, fresh air, and a lantern still burning.', cx, y + 108);
    ctx.fillStyle = '#5cf2b8';
    ctx.font = '700 26px Georgia, serif';
    ctx.fillText(grade(game), cx, y + 150);
    if (game.newBest) {
      ctx.fillStyle = GOLD; ctx.font = '600 16px Georgia, serif';
      ctx.fillText('★ New best escape! ★', cx, y + 180);
    }
    ctx.font = '600 19px Georgia, serif';
    statLines(game).forEach(([k, val], i) => {
      ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(243,229,195,0.75)';
      ctx.fillText(k, cx - 180, y + 222 + i * 36);
      ctx.textAlign = 'right'; ctx.fillStyle = PARCH;
      ctx.fillText(val, cx + 180, y + 222 + i * 36);
    });
    ctx.restore();
    button('again', cx - 130, y + 392, 260, 54, '🕯  Run It Again', mouse, true);
  }

  function draw(game, mouse) {
    buttons.length = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);
    if (!game.level) return;
    const v = view(game);
    drawFloorAndWalls(game, v);
    drawItems(game, v);
    drawWisps(game, v);
    drawPlayer(game, v);
    // Particles above the stone, below the fog's edge.
    for (const pt of game.level.particles) {
      ctx.globalAlpha = 1 - pt.age / pt.life;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(sx(v, pt.x), sy(v, pt.y), Math.max(1.5, pt.size * v.tile), 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawDarkness(game, v);

    if (game.screen === 'play') {
      edgeArrow(game, v, game.level.exit.x + 0.5, game.level.exit.y + 0.5, GOLD, 'GATE');
      if (!game.level.key.got) {
        edgeArrow(game, v, game.level.key.x, game.level.key.y, '#cfdaf5', 'KEY');
      }
      drawHud(game, mouse);
      if (game.mapOpen) {
        ctx.fillStyle = 'rgba(4,6,15,0.72)';
        ctx.fillRect(0, 0, W, H);
        const mw = Math.min(W - 120, (H - 190) * game.level.maze.cols / game.level.maze.rows, 820);
        const mh = mw * game.level.maze.rows / game.level.maze.cols;
        drawMinimap(game, (W - mw) / 2, (H - mh - 30) / 2, mw, true);
        ctx.fillStyle = 'rgba(243,229,195,0.7)';
        ctx.font = '14px Georgia, serif'; ctx.textAlign = 'center';
        ctx.fillText('Press M or click to close the chart', W / 2, H - 34);
      }
      if (game.paused) {
        const { y } = panel(420, 320);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = GOLD; ctx.font = '700 36px Georgia, serif';
        ctx.fillText('⏸ Paused', W / 2, y + 80);
        ctx.fillStyle = PARCH; ctx.font = '16px Georgia, serif';
        ctx.fillText('The lantern waits. The wisps, politely, also wait.', W / 2, y + 118);
        ctx.restore();
        button('resume', W / 2 - 120, y + 150, 240, 50, '▶ Resume', mouse, true);
        button('restart', W / 2 - 120, y + 214, 240, 50, '↺ Restart Run', mouse);
      }
    } else if (game.screen === 'title') {
      drawTitle(game, mouse);
    } else if (game.screen === 'levelclear') {
      drawHud(game, mouse);
      drawLevelClear(game, mouse);
    } else if (game.screen === 'victory') {
      drawVictory(game, mouse);
    }
    // Remember the transform so clicks can be mapped back to cells.
    renderer.lastView = v;
  }

  const renderer = {
    draw,
    buttons,
    lastView: null,
    screenToCell(px, py) {
      const v = renderer.lastView;
      if (!v) return null;
      return {
        x: Math.floor((px - v.ox) / v.tile),
        y: Math.floor((py - v.oy) / v.tile),
      };
    },
    resetCamera() { camInit = false; },
  };
  return renderer;
}
