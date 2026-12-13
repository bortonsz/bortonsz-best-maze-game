// Entry point: input (keyboard + mouse), the frame loop, and screen flow
// for The Gilded Labyrinth. Simulation lives in world.js, drawing in
// render.js; this file only wires them to the browser.
import { createGame, startRun, loadLevel, update, clickToMove, nextLevel } from './world.js';
import { createRenderer } from './render.js';
import { ensureAudio, playEvent, toggleMute } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const game = createGame(seed);
loadLevel(game, 0); // a lit maze behind the title
const renderer = createRenderer(canvas);

const keys = new Set();
const mouse = { x: -1, y: -1 };
let announced = '';

function announce(text) {
  if (text !== announced) { announced = text; status.textContent = text; }
}

function begin() {
  ensureAudio();
  playEvent('click');
  game.newBest = false;
  startRun(game);
  renderer.resetCamera();
  announce('Depth one. Find the brass key, then reach the gilded gate.');
}

function act(id) {
  ensureAudio();
  if (id === 'start' || id === 'again' || id === 'restart') begin();
  else if (id === 'next') {
    playEvent('click');
    nextLevel(game);
    renderer.resetCamera();
    announce(`${game.level.spec.name}. Find the brass key.`);
  } else if (id === 'pause') { game.paused = !game.paused; playEvent('click'); }
  else if (id === 'resume') { game.paused = false; playEvent('click'); }
  else if (id === 'map') { game.mapOpen = !game.mapOpen; playEvent('click'); }
  else if (id === 'mute') { toggleMute(); }
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  ensureAudio();
  keys.add(k);
  if (k === 'enter' || k === ' ') {
    if (game.screen === 'title' || game.screen === 'victory') begin();
    else if (game.screen === 'levelclear') act('next');
  }
  if (k === 'p' || k === 'escape') {
    if (game.screen === 'play') game.paused = !game.paused;
  }
  if (k === 'm' || k === 'tab') {
    e.preventDefault();
    if (game.screen === 'play') game.mapOpen = !game.mapOpen;
  }
  if (k === 'r' && game.screen === 'play') begin();
});

window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  mouse.x = e.clientX; mouse.y = e.clientY;
  for (const b of renderer.buttons) {
    if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) {
      act(b.id);
      return;
    }
  }
  if (game.screen !== 'play' || game.paused) return;
  if (game.mapOpen) { game.mapOpen = false; return; }
  const cell = renderer.screenToCell(mouse.x, mouse.y);
  if (cell && clickToMove(game, cell.x, cell.y)) playEvent('click');
  else playEvent('bump');
});

function readInput() {
  let x = 0, y = 0;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (keys.has('w') || keys.has('arrowup')) y -= 1;
  if (keys.has('s') || keys.has('arrowdown')) y += 1;
  return { x, y, sprint: keys.has('shift') };
}

const shot = params.get('shot');
if (shot) stageShot(game, shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const events = update(game, dt, readInput());
  for (const ev of events) playEvent(ev);
  if (events.includes('clear')) announce('Depth cleared. Press Enter to descend.');
  if (events.includes('victory')) announce('You escaped the Gilded Labyrinth.');
  renderer.draw(game, mouse);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
