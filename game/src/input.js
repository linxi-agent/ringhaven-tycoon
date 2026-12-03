// Mouse and keyboard: clicks land on the same rectangles render.js draws,
// keys mirror them (1–6 build, arrows move the plot cursor, Enter builds).
import { BUILDINGS, SLOT_COLS } from './config.js';
import {
  AGAIN_RECT, CREW_RECT, DEMOLISH_RECT, FIRE_RECT, HIRE_RECT, SOUND_RECT,
  START_RECT, STOCK_RECT, UPGRADE_RECT, buildCardRect, priceRect, speedRect,
} from './render.js';
import { buildAt, buyStock, demolishAt, fireStaff, hireStaff, setPriceTier, slotRect, upgradeAt } from './world.js';

function inside(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function slotAtPoint(x, y) {
  for (let i = 0; i < 15; i += 1) {
    if (inside(x, y, slotRect(i))) return i;
  }
  return -1;
}

// Returns a sound cue name, or null. Mutates ui/world through the world action API only.
export function handleClick(world, ui, x, y) {
  if (ui.screen === 'title') {
    if (inside(x, y, START_RECT)) { ui.screen = 'play'; return 'start'; }
    return null;
  }
  if (ui.screen === 'over') {
    if (inside(x, y, AGAIN_RECT)) return 'restart';
    return null;
  }
  if (ui.crewView) {
    ui.crewView = false;
    return 'click';
  }
  for (let i = 0; i < BUILDINGS.length; i += 1) {
    if (inside(x, y, buildCardRect(i))) {
      ui.selectedBuilding = ui.selectedBuilding === BUILDINGS[i].id ? null : BUILDINGS[i].id;
      return 'click';
    }
  }
  const slotIndex = slotAtPoint(x, y);
  if (slotIndex !== -1) {
    ui.selectedSlot = slotIndex;
    ui.cursorSlot = slotIndex;
    const slot = world.slots[slotIndex];
    if (!slot.buildingId && ui.selectedBuilding) {
      return buildAt(world, slotIndex, ui.selectedBuilding) ? 'build' : 'error';
    }
    return 'click';
  }
  const selected = ui.selectedSlot >= 0 ? world.slots[ui.selectedSlot] : null;
  if (selected && selected.buildingId) {
    if (inside(x, y, UPGRADE_RECT)) return upgradeAt(world, ui.selectedSlot) ? 'build' : 'error';
    if (inside(x, y, DEMOLISH_RECT)) return demolishAt(world, ui.selectedSlot) ? 'click' : 'error';
  }
  if (inside(x, y, HIRE_RECT)) return hireStaff(world) ? 'click' : 'error';
  if (inside(x, y, FIRE_RECT)) return fireStaff(world) ? 'click' : 'error';
  for (let i = 0; i < 3; i += 1) {
    if (inside(x, y, priceRect(i))) return setPriceTier(world, i) ? 'click' : 'error';
  }
  if (inside(x, y, STOCK_RECT)) return buyStock(world) ? 'click' : 'error';
  for (let i = 0; i < 4; i += 1) {
    if (inside(x, y, speedRect(i))) {
      if (i === 0) ui.paused = !ui.paused;
      else { ui.speed = [1, 1, 2, 4][i]; ui.paused = false; }
      return 'click';
    }
  }
  if (inside(x, y, CREW_RECT)) { ui.crewView = true; return 'click'; }
  if (inside(x, y, SOUND_RECT)) { ui.muted = !ui.muted; return 'click'; }
  return null;
}

export function handleKey(world, ui, key) {
  if (ui.screen === 'title') {
    if (key === 'Enter' || key === ' ') { ui.screen = 'play'; return 'start'; }
    return null;
  }
  if (ui.screen === 'over') {
    if (key === 'r' || key === 'R' || key === 'Enter') return 'restart';
    return null;
  }
  if (key >= '1' && key <= '6') {
    ui.selectedBuilding = BUILDINGS[Number(key) - 1].id;
    return 'click';
  }
  if (key === ' ') { ui.paused = !ui.paused; return 'click'; }
  if (key === 'c' || key === 'C') { ui.crewView = !ui.crewView; return 'click'; }
  if (key === 'm' || key === 'M') { ui.muted = !ui.muted; return 'click'; }
  if (key === 'f' || key === 'F') {
    ui.speed = ui.speed === 1 ? 2 : ui.speed === 2 ? 4 : 1;
    ui.paused = false;
    return 'click';
  }
  if (key === 'Escape') { ui.crewView = false; ui.selectedBuilding = null; return 'click'; }
  if (key === 'u' || key === 'U') {
    return ui.selectedSlot >= 0 && upgradeAt(world, ui.selectedSlot) ? 'build' : 'error';
  }
  const arrows = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -SLOT_COLS, ArrowDown: SLOT_COLS };
  if (key in arrows) {
    const next = Math.max(0, Math.min(14, ui.cursorSlot + arrows[key]));
    ui.cursorSlot = next;
    ui.selectedSlot = next;
    ui.hoverSlot = next;
    return 'click';
  }
  if (key === 'Enter') {
    const slot = world.slots[ui.cursorSlot];
    ui.selectedSlot = ui.cursorSlot;
    if (slot && !slot.buildingId && ui.selectedBuilding) {
      return buildAt(world, ui.cursorSlot, ui.selectedBuilding) ? 'build' : 'error';
    }
    return 'click';
  }
  return null;
}
