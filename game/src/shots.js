// Screenshot staging: ?shot=start|play|map|end&seed=1 puts the game into a
// representative, deterministic scene so screenshots/ are real renders of
// this code in a browser, exactly as a player would see them.
import { startRun, loadLevel, LEVELS } from './world.js';
import { findPath } from './maze.js';

// Walk the player along real corridors (through the game's own pathfinding)
// so explored stone, steps and the clock all look like an honest run.
function walkTo(game, tx, ty, fraction = 1) {
  const { level } = game;
  const path = findPath(level.maze, Math.floor(level.player.x), Math.floor(level.player.y), tx, ty);
  if (!path) return;
  const steps = Math.max(1, Math.floor((path.length - 1) * fraction));
  for (let i = 1; i <= steps; i++) {
    level.player.x = path[i].x + 0.5;
    level.player.y = path[i].y + 0.5;
    game.steps++;
    game.distance++;
    // Reveal around the lantern exactly as update() does, via a tiny step.
    revealAround(game);
  }
  level.player.moving = 2.4;
}

function revealAround(game) {
  const { level } = game;
  const r = 2.7;
  for (let y = 0; y < level.maze.rows; y++) {
    for (let x = 0; x < level.maze.cols; x++) {
      const dx = x + 0.5 - level.player.x, dy = y + 0.5 - level.player.y;
      if (dx * dx + dy * dy <= r * r) {
        const i = y * level.maze.cols + x;
        if (!level.explored[i]) { level.explored[i] = 1; level.exploredCount++; }
      }
    }
  }
}

export function stageShot(game, name) {
  game.clock = 12.4;
  if (name === 'start') {
    loadLevel(game, 0);
    game.screen = 'title';
    // A hint of explored stone behind the title panel.
    walkTo(game, game.level.keyCell.x, game.level.keyCell.y, 0.45);
    return;
  }
  if (name === 'play' || name === 'map') {
    startRun(game);
    loadLevel(game, 1);
    game.levelIndex = 1;
    game.time = 96; game.steps = 0; game.distance = 0;
    game.gemsGot = 4; game.gemsTotal = 15;
    // Trek most of the way to the key, lantern lit, wisps abroad.
    walkTo(game, game.level.keyCell.x, game.level.keyCell.y, 0.72);
    game.time = 96;
    game.message = 'The chart fills in behind you. The key glints ahead.';
    game.messageUntil = game.clock + 30;
    if (name === 'map') game.mapOpen = true;
    return;
  }
  if (name === 'end') {
    startRun(game);
    loadLevel(game, LEVELS.length - 1);
    game.levelIndex = LEVELS.length - 1;
    walkTo(game, game.level.exit.x, game.level.exit.y, 1);
    game.level.hasKey = true;
    game.level.key.got = true;
    game.level.gateOpen = 1;
    game.time = 312; game.penalty = 10; game.catches = 2;
    game.steps = 486; game.gemsGot = 19; game.gemsTotal = 27;
    game.screen = 'victory';
    game.newBest = true;
  }
}
