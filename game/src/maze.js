// Maze generation and pathfinding. A maze is a grid of cells; each cell
// knows which of its four walls stand. Generation is a recursive-backtracker
// (perfect maze) with a few walls knocked down afterwards ("braiding") so
// the labyrinth has loops to escape through, not only dead ends.
import { makeRng } from './random.js';

export const DIRS = [
  { x: 0, y: -1, wall: 'n', opp: 's' },
  { x: 1, y: 0, wall: 'e', opp: 'w' },
  { x: 0, y: 1, wall: 's', opp: 'n' },
  { x: -1, y: 0, wall: 'w', opp: 'e' },
];

export function generateMaze(cols, rows, seed, braid = 0.14) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, n: true, e: true, s: true, w: true, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  const stack = [at(0, 0)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cur.x + d.x, cur.y + d.y) }))
      .filter(({ next }) => next && !next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = options[Math.floor(rng() * options.length)];
    cur[d.wall] = false;
    next[d.opp] = false;
    next.seen = true;
    stack.push(next);
  }

  // Braid: open some dead ends into loops.
  for (const cell of cells) {
    const walls = DIRS.filter((d) => cell[d.wall] && at(cell.x + d.x, cell.y + d.y));
    const open = 4 - DIRS.filter((d) => cell[d.wall]).length;
    if (open === 1 && walls.length && rng() < braid + 0.35) {
      const d = walls[Math.floor(rng() * walls.length)];
      cell[d.wall] = false;
      at(cell.x + d.x, cell.y + d.y)[d.opp] = false;
    } else if (walls.length && rng() < braid * 0.35) {
      const d = walls[Math.floor(rng() * walls.length)];
      cell[d.wall] = false;
      at(cell.x + d.x, cell.y + d.y)[d.opp] = false;
    }
  }
  for (const cell of cells) delete cell.seen;
  return { cols, rows, cells, at };
}

// Breadth-first distances (in cells) from a start cell, following open walls.
export function distances(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [maze.at(sx, sy)];
  dist[sy * maze.cols + sx] = 0;
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d0 = dist[cur.y * maze.cols + cur.x];
    for (const d of DIRS) {
      if (cur[d.wall]) continue;
      const next = maze.at(cur.x + d.x, cur.y + d.y);
      if (next && dist[next.y * maze.cols + next.x] === -1) {
        dist[next.y * maze.cols + next.x] = d0 + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest cell path from (sx,sy) to (tx,ty), inclusive, or null.
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [maze.at(sx, sy)];
  prev[sy * maze.cols + sx] = -1;
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    if (cur.x === tx && cur.y === ty) break;
    for (const d of DIRS) {
      if (cur[d.wall]) continue;
      const next = maze.at(cur.x + d.x, cur.y + d.y);
      if (next && prev[next.y * maze.cols + next.x] === -2) {
        prev[next.y * maze.cols + next.x] = cur.y * maze.cols + cur.x;
        queue.push(next);
      }
    }
  }
  if (prev[ty * maze.cols + tx] === -2) return null;
  const path = [];
  let idx = ty * maze.cols + tx;
  while (idx !== -1) {
    path.push({ x: idx % maze.cols, y: Math.floor(idx / maze.cols) });
    idx = prev[idx];
  }
  return path.reverse();
}

export function deadEnds(maze) {
  return maze.cells.filter(
    (c) => DIRS.filter((d) => c[d.wall]).length === 3,
  );
}
