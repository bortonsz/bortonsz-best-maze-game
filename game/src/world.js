// Game state and simulation for The Gilded Labyrinth: three depths of a
// lantern-lit maze. Find the brass key, open the gilded gate, and escape
// before the wisps tax your time. The run is timed and every step counted.
import { generateMaze, distances, findPath, deadEnds, DIRS } from './maze.js';
import { makeRng, clamp } from './random.js';

export const LEVELS = [
  { name: 'Depth I — The Threshold', cols: 13, rows: 10, wisps: 1, gems: 6, par: 75 },
  { name: 'Depth II — The Sunken Halls', cols: 17, rows: 13, wisps: 2, gems: 9, par: 120 },
  { name: 'Depth III — The Gilded Deep', cols: 21, rows: 15, wisps: 3, gems: 12, par: 175 },
];

export const TILE = 56; // pixels per cell at zoom 1

export function createGame(seed = 1) {
  return {
    seed,
    screen: 'title', // title | play | levelclear | victory
    paused: false,
    mapOpen: false,
    levelIndex: 0,
    level: null,
    time: 0, // total run seconds (penalties included)
    penalty: 0,
    steps: 0,
    distance: 0,
    gemsTotal: 0,
    gemsGot: 0,
    catches: 0,
    message: '',
    messageUntil: 0,
    clock: 0, // animation clock, always runs
    shake: 0,
    flash: 0,
    best: loadBest(),
  };
}

function loadBest() {
  try {
    const raw = localStorage.getItem('gilded-labyrinth-best');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function saveBest(game) {
  try {
    localStorage.setItem('gilded-labyrinth-best', JSON.stringify({
      time: Math.round(game.time), steps: game.steps, gems: game.gemsGot,
    }));
  } catch { /* private mode: no persistence, no problem */ }
}

export function startRun(game) {
  game.time = 0; game.penalty = 0; game.steps = 0; game.distance = 0;
  game.gemsTotal = 0; game.gemsGot = 0; game.catches = 0;
  game.levelIndex = 0;
  loadLevel(game, 0);
  game.screen = 'play';
  game.paused = false;
  say(game, 'Find the brass key. The gilded gate will not open without it.');
}

export function loadLevel(game, index) {
  const spec = LEVELS[index];
  const seed = game.seed * 1000 + index * 77 + 13;
  const maze = generateMaze(spec.cols, spec.rows, seed);
  const rng = makeRng(seed ^ 0x9e3779b9);
  const dist = distances(maze, 0, 0);

  // Exit: the farthest cell from the entrance. Key: far, but off the
  // direct route — a distant dead end that is not the exit.
  let exit = maze.at(0, 0);
  for (const c of maze.cells) {
    if (dist[c.y * spec.cols + c.x] > dist[exit.y * spec.cols + exit.x]) exit = c;
  }
  const ends = deadEnds(maze).filter((c) => c !== exit && !(c.x === 0 && c.y === 0));
  ends.sort((a, b) => dist[b.y * spec.cols + b.x] - dist[a.y * spec.cols + a.x]);
  const keyCell = ends[Math.min(1, ends.length - 1)] || maze.at(spec.cols - 1, 0);

  // Gems and oil hide in the remaining dead ends first, then anywhere far.
  const taken = new Set([`0,0`, `${exit.x},${exit.y}`, `${keyCell.x},${keyCell.y}`]);
  const spots = [...ends.slice(2)];
  const far = maze.cells
    .filter((c) => dist[c.y * spec.cols + c.x] > 6)
    .sort(() => rng() - 0.5);
  for (const c of far) if (!spots.includes(c)) spots.push(c);
  const place = (kind, count) => {
    const out = [];
    for (const c of spots) {
      if (out.length >= count) break;
      const id = `${c.x},${c.y}`;
      if (taken.has(id)) continue;
      taken.add(id);
      out.push({ kind, cx: c.x, cy: c.y, x: c.x + 0.5, y: c.y + 0.5, got: false, phase: rng() * 6.28 });
    }
    return out;
  };
  const gems = place('gem', spec.gems);
  const oils = place('oil', 3);
  const torches = place('torch', Math.round(spec.cols / 3));

  const wisps = [];
  for (let i = 0; i < spec.wisps; i++) {
    const c = far[Math.floor(rng() * Math.max(1, far.length))] || exit;
    wisps.push({
      x: c.x + 0.5, y: c.y + 0.5, path: [], speed: 1.55 + index * 0.22,
      retarget: rng() * 2, phase: rng() * 6.28,
    });
  }

  game.level = {
    spec, maze, exit, keyCell,
    player: { x: 0.5, y: 0.5, vx: 0, vy: 0, face: 1, moving: 0, invuln: 0 },
    hasKey: false,
    key: { x: keyCell.x + 0.5, y: keyCell.y + 0.5, got: false, phase: 0 },
    gems, oils, torches, wisps,
    explored: new Uint8Array(spec.cols * spec.rows),
    exploredCount: 0,
    oil: 100,
    stamina: 100,
    path: [], // click-to-move waypoints (cell centres)
    particles: [],
    levelTime: 0,
    gateOpen: 0, // 0 shut .. 1 open animation
  };
  game.gemsTotal += gems.length;
  reveal(game);
}

export function say(game, text, seconds = 4.5) {
  game.message = text;
  game.messageUntil = game.clock + seconds;
}

// The map fills as you go: cells near the lantern become explored forever.
function reveal(game) {
  const { level } = game;
  const { maze, player } = level;
  const r = 2.7;
  const x0 = Math.max(0, Math.floor(player.x - r - 1));
  const x1 = Math.min(maze.cols - 1, Math.floor(player.x + r + 1));
  const y0 = Math.max(0, Math.floor(player.y - r - 1));
  const y1 = Math.min(maze.rows - 1, Math.floor(player.y + r + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - player.x, dy = y + 0.5 - player.y;
      if (dx * dx + dy * dy <= r * r) {
        const i = y * maze.cols + x;
        if (!level.explored[i]) { level.explored[i] = 1; level.exploredCount++; }
      }
    }
  }
}

// Solid test for a circle against the maze walls. Walls live on cell edges;
// a point collides when it crosses a standing wall of its cell (or a
// neighbour's, at corners).
function collide(level, x, y, radius) {
  const { maze } = level;
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let gy = cy - 1; gy <= cy + 1; gy++) {
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      const cell = maze.at(gx, gy);
      if (!cell) {
        // Outside the maze is solid.
        if (x > gx - radius && x < gx + 1 + radius && y > gy - radius && y < gy + 1 + radius) {
          if (gx < 0 || gy < 0 || gx >= maze.cols || gy >= maze.rows) {
            const nx = clamp(x, gx, gx + 1), ny = clamp(y, gy, gy + 1);
            if ((x - nx) ** 2 + (y - ny) ** 2 < radius * radius) return true;
          }
        }
        continue;
      }
      // Each standing wall is a segment on the cell edge (thickness 0.09).
      const t = 0.055;
      const segs = [];
      if (cell.n) segs.push([gx - t, gy - t, gx + 1 + t, gy + t]);
      if (cell.s) segs.push([gx - t, gy + 1 - t, gx + 1 + t, gy + 1 + t]);
      if (cell.w) segs.push([gx - t, gy - t, gx + t, gy + 1 + t]);
      if (cell.e) segs.push([gx + 1 - t, gy - t, gx + 1 + t, gy + 1 + t]);
      for (const [x0, y0, x1, y1] of segs) {
        const nx = clamp(x, x0, x1), ny = clamp(y, y0, y1);
        if ((x - nx) ** 2 + (y - ny) ** 2 < radius * radius) return true;
      }
    }
  }
  // The shut gilded gate blocks its cell.
  if (!level.hasKey || level.gateOpen < 0.6) {
    const gx = level.exit.x, gy = level.exit.y;
    if (Math.abs(x - (gx + 0.5)) < 0.34 + radius && Math.abs(y - (gy + 0.5)) < 0.34 + radius) {
      return true;
    }
  }
  return false;
}

function burst(level, x, y, color, n = 16, speed = 1.6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    level.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4,
      life: 0.7 + Math.random() * 0.5, age: 0, color, size: 0.03 + Math.random() * 0.05,
    });
  }
}

// input: {x, y} desired direction (-1..1), sprint bool. Returns events
// (strings) for the audio layer: step, gem, oil, key, gate, catch, clear…
export function update(game, dt, input) {
  const events = [];
  game.clock += dt;
  game.shake = Math.max(0, game.shake - dt * 2.2);
  game.flash = Math.max(0, game.flash - dt * 1.8);
  if (game.screen !== 'play' || game.paused) return events;

  const { level } = game;
  const p = level.player;
  game.time += dt;
  level.levelTime += dt;
  p.invuln = Math.max(0, p.invuln - dt);
  level.oil = Math.max(0, level.oil - dt * 0.55);

  // --- movement: keys win; otherwise follow the click-to-move path ---
  let dx = input.x, dy = input.y;
  if (dx !== 0 || dy !== 0) level.path = [];
  else if (level.path.length) {
    const target = level.path[0];
    const tx = target.x + 0.5 - p.x, ty = target.y + 0.5 - p.y;
    if (Math.hypot(tx, ty) < 0.09) level.path.shift();
    else { dx = tx; dy = ty; }
  }
  const len = Math.hypot(dx, dy);
  const sprinting = input.sprint && len > 0 && level.stamina > 1;
  level.stamina = clamp(level.stamina + (sprinting ? -26 : 15) * dt, 0, 100);
  const speed = sprinting ? 4.6 : 3.15;
  let moved = 0;
  if (len > 0) {
    const ux = dx / len, uy = dy / len;
    const stepX = ux * speed * dt, stepY = uy * speed * dt;
    if (!collide(level, p.x + stepX, p.y, 0.27)) { p.x += stepX; moved += Math.abs(stepX); }
    if (!collide(level, p.x, p.y + stepY, 0.27)) { p.y += stepY; moved += Math.abs(stepY); }
    if (moved > 0) {
      p.face = ux !== 0 ? Math.sign(ux) : p.face;
      p.moving += dt * (sprinting ? 13 : 10);
      const before = Math.floor(game.distance);
      game.distance += moved;
      if (Math.floor(game.distance) > before) { game.steps++; events.push('step'); }
    }
  }
  p.speedNow = moved / Math.max(dt, 1e-4);
  reveal(game);

  // --- pickups ---
  const near = (o, r) => Math.hypot(o.x - p.x, o.y - p.y) < r;
  if (!level.key.got && near(level.key, 0.55)) {
    level.key.got = true; level.hasKey = true;
    burst(level, level.key.x, level.key.y, '#ffd76a', 26, 2);
    say(game, 'Brass key in hand. Follow the golden beacon to the gate.');
    events.push('key');
  }
  for (const gem of level.gems) {
    if (!gem.got && near(gem, 0.5)) {
      gem.got = true; game.gemsGot++;
      burst(level, gem.x, gem.y, '#7de8ff', 14, 1.4);
      events.push('gem');
    }
  }
  for (const oil of level.oils) {
    if (!oil.got && near(oil, 0.5)) {
      oil.got = true; level.oil = clamp(level.oil + 45, 0, 100);
      burst(level, oil.x, oil.y, '#ffb35c', 12, 1.2);
      say(game, 'Lantern oil topped up.', 2.2);
      events.push('oil');
    }
  }

  // --- the gate ---
  const exitC = { x: level.exit.x + 0.5, y: level.exit.y + 0.5 };
  if (level.hasKey && level.gateOpen < 1 && Math.hypot(exitC.x - p.x, exitC.y - p.y) < 1.6) {
    if (level.gateOpen === 0) events.push('gate');
    level.gateOpen = Math.min(1, level.gateOpen + dt * 0.9);
  }
  if (level.hasKey && level.gateOpen >= 0.6 && Math.hypot(exitC.x - p.x, exitC.y - p.y) < 0.42) {
    burst(level, exitC.x, exitC.y, '#ffe9a3', 40, 2.6);
    if (game.levelIndex >= LEVELS.length - 1) {
      game.screen = 'victory';
      if (!game.best || game.time < game.best.time) { saveBest(game); game.best = loadBest(); game.newBest = true; }
      events.push('victory');
    } else {
      game.screen = 'levelclear';
      events.push('clear');
    }
    return events;
  }
  if (!level.hasKey && Math.hypot(exitC.x - p.x, exitC.y - p.y) < 1.15) {
    say(game, 'The gilded gate is locked. It wants a brass key.', 2.4);
  }

  // --- wisps: wander the maze; a touch costs five seconds ---
  for (const w of level.wisps) {
    w.retarget -= dt;
    if (!w.path.length || w.retarget <= 0) {
      const tx = Math.floor(Math.random() * level.maze.cols);
      const ty = Math.floor(Math.random() * level.maze.rows);
      const path = findPath(level.maze, Math.floor(w.x), Math.floor(w.y), tx, ty);
      if (path && path.length > 1) w.path = path.slice(1);
      w.retarget = 6 + Math.random() * 6;
    }
    if (w.path.length) {
      const t = w.path[0];
      const tx = t.x + 0.5 - w.x, ty = t.y + 0.5 - w.y;
      const d = Math.hypot(tx, ty);
      if (d < 0.08) w.path.shift();
      else {
        // Wisps drift toward you when close: they can smell lantern oil.
        const pd = Math.hypot(p.x - w.x, p.y - w.y);
        const chase = pd < 3.2 && p.invuln <= 0;
        const gx = chase ? (p.x - w.x) / pd : tx / d;
        const gy = chase ? (p.y - w.y) / pd : ty / d;
        const nx = w.x + gx * w.speed * dt, ny = w.y + gy * w.speed * dt;
        if (!collide(level, nx, w.y, 0.22)) w.x = nx;
        if (!collide(level, w.x, ny, 0.22)) w.y = ny;
      }
    }
    if (p.invuln <= 0 && Math.hypot(p.x - w.x, p.y - w.y) < 0.5) {
      game.time += 5; game.penalty += 5; game.catches++;
      p.invuln = 2.2; game.shake = 0.7; game.flash = 0.8;
      burst(level, p.x, p.y, '#b48cff', 24, 2.2);
      say(game, 'A wisp brushes your lantern — five seconds lost!', 3);
      // The wisp recoils to a far corner.
      const far = level.maze.cells[level.maze.cells.length - 1];
      w.x = far.x + 0.5; w.y = far.y + 0.5; w.path = [];
      events.push('catch');
    }
  }

  // --- particles ---
  for (const pt of level.particles) {
    pt.age += dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vx *= 0.92; pt.vy = pt.vy * 0.92 - dt * 0.6;
  }
  level.particles = level.particles.filter((pt) => pt.age < pt.life);
  return events;
}

export function clickToMove(game, cellX, cellY) {
  const { level } = game;
  if (!level || game.screen !== 'play') return false;
  const p = level.player;
  // Only charted stone can be clicked: the fog must be walked, not clicked.
  const tx = clamp(cellX, 0, level.maze.cols - 1);
  const ty = clamp(cellY, 0, level.maze.rows - 1);
  if (!level.explored[ty * level.maze.cols + tx]) return false;
  const path = findPath(
    level.maze,
    clamp(Math.floor(p.x), 0, level.maze.cols - 1),
    clamp(Math.floor(p.y), 0, level.maze.rows - 1),
    tx, ty,
  );
  if (!path || path.length < 2) return false;
  level.path = path.slice(1);
  return true;
}

export function nextLevel(game) {
  game.levelIndex++;
  loadLevel(game, game.levelIndex);
  game.screen = 'play';
  say(game, `${LEVELS[game.levelIndex].name}. Another key, another gate.`);
}

export function grade(game) {
  const par = LEVELS.reduce((s, l) => s + l.par, 0);
  const ratio = game.time / par;
  const gemRatio = game.gemsTotal ? game.gemsGot / game.gemsTotal : 0;
  const score = ratio - gemRatio * 0.18;
  if (score <= 0.72) return 'S — Keeper of the Deep';
  if (score <= 0.95) return 'A — Lantern Bearer';
  if (score <= 1.25) return 'B — Maze Walker';
  return 'C — Out, at last';
}

export function fmtTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export { DIRS };
