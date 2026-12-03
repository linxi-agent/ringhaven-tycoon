// Screenshot scenes behind ?shot=cover|title|profit|staff. Each scene plays the real
// rules forward with a simple autopilot (build in a sane order, keep shelves stocked,
// staff the modules, price by reputation), so every frame is a true moment of the game.
import { DAY_SECONDS, EVENTS, buildingById } from './config.js';
import { buildAt, buyStock, demolishAt, hireStaff, powerState, setPriceTier, staffNeeded, stepWorld, upgradeAt } from './world.js';

const BUILD_PLAN = ['dock', 'noodle', 'garden', 'sleep', 'arcade', 'solar', 'noodle', 'sleep', 'dock', 'arcade', 'garden', 'sleep', 'arcade', 'noodle', 'solar'];

function dailyCosts(world) {
  let upkeep = 0;
  for (const slot of world.slots) {
    if (slot.buildingId) upkeep += Math.round(buildingById(slot.buildingId).upkeep * (1 + 0.3 * (slot.level - 1)));
  }
  return world.staff * 7 + upkeep;
}

export function autopilot(world) {
  if (world.over) return;
  // Cash discipline: always keep enough reserve to survive tonight's settlement.
  const reserve = dailyCosts(world) + 70;
  if (world.stock < 8 && world.money > 60) buyStock(world);
  const wantStaff = Math.min(20, staffNeeded(world) + 1);
  if (world.staff < wantStaff && world.money > reserve + 40) hireStaff(world);
  const tier = world.reputation > 68 ? 2 : world.reputation < 34 ? 0 : 1;
  if (world.priceTier !== tier) setPriceTier(world, tier);
  const built = world.slots.filter((s) => s.buildingId).length;
  const nextId = BUILD_PLAN[Math.min(built, BUILD_PLAN.length - 1)];
  const empty = world.slots.findIndex((s) => !s.buildingId);
  const def = buildingById(nextId);
  if (empty !== -1 && def && world.money >= def.cost + reserve) {
    buildAt(world, empty, nextId);
    return;
  }
  if (world.money > 320 + reserve) {
    let best = -1;
    let bestEarned = -1;
    world.slots.forEach((slot, i) => {
      if (slot.buildingId && slot.level < 3 && slot.earnedTotal > bestEarned) {
        best = i;
        bestEarned = slot.earnedTotal;
      }
    });
    if (best !== -1) upgradeAt(world, best);
  }
}

export function runAutopilot(world, seconds) {
  let elapsed = 0;
  let sinceDecision = 1;
  while (elapsed < seconds && !world.over) {
    stepWorld(world, 0.1);
    elapsed += 0.1;
    sinceDecision += 0.1;
    if (sinceDecision >= 1) {
      autopilot(world);
      sinceDecision = 0;
    }
  }
}

export function stageShot(name, world, ui) {
  if (name === 'title') {
    runAutopilot(world, DAY_SECONDS * 2.2);
    ui.screen = 'title';
    return;
  }
  if (name === 'profit') {
    runAutopilot(world, DAY_SECONDS * 40);
    ui.screen = 'over';
    return;
  }
  if (name === 'staff') {
    runAutopilot(world, DAY_SECONDS * 7.5);
    ui.screen = 'play';
    ui.crewView = true;
    return;
  }
  // cover: a busy mid-season station with every system on show — and plots still
  // empty, so the buildable land and its prices read at a glance.
  runAutopilot(world, DAY_SECONDS * 8.5);
  // Free a few plots for the camera, but keep the solar arrays so power stays healthy.
  for (let i = world.slots.length - 1; i >= 0 && world.slots.filter((s) => s.buildingId).length > 12; i -= 1) {
    if (world.slots[i].buildingId && world.slots[i].buildingId !== 'solar') demolishAt(world, i);
  }
  const surge = EVENTS.find((e) => e.id === 'surge');
  world.event = { def: surge, daysLeft: 2 };
  if (powerState(world).brownout) {
    const empty = world.slots.findIndex((s) => !s.buildingId);
    if (empty !== -1) buildAt(world, empty, 'solar');
  }
  ui.screen = 'play';
  ui.crewView = false;
  ui.selectedBuilding = 'arcade';
  const sleepIndex = world.slots.findIndex((s) => s.buildingId === 'sleep');
  ui.selectedSlot = sleepIndex === -1 ? 0 : sleepIndex;
  ui.cursorSlot = ui.selectedSlot;
  // A few more seconds so guests are mid-walk and coins are in the air.
  for (let i = 0; i < 30; i += 1) stepWorld(world, 0.1);
}
