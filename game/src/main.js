// Ringhaven Tycoon boot: canvas, game loop, speed controls and event wiring.
// The simulation lives in world.js; this file only feeds it time and input.
import { VIEW } from './config.js';
import { createWorld, stepWorld } from './world.js';
import { drawGame } from './render.js';
import { handleClick, handleKey, slotAtPoint } from './input.js';
import { playCue } from './audio.js';
import { seedFromQuery } from './random.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(location.search);
const seed = seedFromQuery(location.search);
let world = createWorld(seed);
const ui = {
  screen: 'title',
  selectedBuilding: null,
  selectedSlot: -1,
  cursorSlot: 0,
  hoverSlot: -1,
  crewView: false,
  paused: false,
  speed: 1,
  muted: false,
  time: 0,
};
const shotName = params.get('shot');
const shotMode = shotName !== null;
if (shotMode) {
  stageShot(shotName, world, ui);
  ui.time = 3.2;
}

function restart() {
  world = createWorld(seed + Math.floor(ui.time * 10) + world.day);
  ui.screen = 'play';
  ui.selectedBuilding = null;
  ui.selectedSlot = -1;
  ui.crewView = false;
  ui.paused = false;
  ui.speed = 1;
  playCue('start', ui.muted);
}

function toGameCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

canvas.addEventListener('click', (event) => {
  const { x, y } = toGameCoords(event);
  const cue = handleClick(world, ui, x, y);
  if (cue === 'restart') restart();
  else playCue(cue, ui.muted);
});
canvas.addEventListener('mousemove', (event) => {
  const { x, y } = toGameCoords(event);
  ui.hoverSlot = slotAtPoint(x, y);
});
window.addEventListener('keydown', (event) => {
  if ([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) event.preventDefault();
  const cue = handleKey(world, ui, event.key);
  if (cue === 'restart') restart();
  else playCue(cue, ui.muted);
});

let last = performance.now();
let lastDay = world.day;
let lastFxCount = 0;
let overAnnounced = false;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ui.time += dt;
  if (!shotMode && ui.screen === 'play' && !ui.paused) {
    stepWorld(world, dt * ui.speed);
    if (world.fx.length > lastFxCount) playCue('coin', ui.muted);
    lastFxCount = world.fx.length;
    if (world.day !== lastDay) {
      lastDay = world.day;
      playCue('day', ui.muted);
      status.textContent = `Day ${world.day}. Money ${Math.floor(world.money)} credits.`;
    }
    if (world.over && !overAnnounced) {
      overAnnounced = true;
      ui.screen = 'over';
      playCue(world.over.win ? 'win' : 'lose', ui.muted);
      status.textContent = world.over.reason;
    }
  }
  drawGame(ctx, world, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated play-testing in a headless browser.
window.__ringhaven = { get world() { return world; }, ui, restart };
