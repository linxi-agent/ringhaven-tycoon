// Guests and crew moving through the station: guests dock, walk the deck lanes to a
// building, pay, and leave; crew wander between modules so staffing is visible.
import { DAY_SECONDS, levelMul } from './config.js';
import { dailyDemand, isOpen, powerState, serveGuest, slotRect, staffCoverage } from './world.js';

export const CREW_NAMES = ['Mika', 'Tomas', 'Priya', 'Jonas', 'Aiko', 'Ruth', 'Omar', 'Lena', 'Kofi', 'Sana', 'Diego', 'Iris', 'Noor', 'Felix', 'Amara', 'Hugo', 'Yuki', 'Petra', 'Silas', 'Mina'];
const GUEST_COLORS = ['#ffd9a0', '#a0e7ff', '#ffb3d9', '#c3ffb3', '#e6ccff', '#fff3a0', '#a0ffd9'];
const LANE_X = [12, 188, 364, 540, 716, 892]; // vertical deck seams guests walk along
const MAX_GUESTS = 42;

function laneYForRow(row) {
  return 70 + row * 164 + 160;
}

function dockSpawnPoint(world) {
  const dockIndex = world.slots.findIndex((s) => s.buildingId === 'dock');
  if (dockIndex === -1) return { x: 30, y: 560 };
  const r = slotRect(dockIndex);
  return { x: r.x + r.w / 2, y: laneYForRow(r.row) };
}

function routeTo(world, guest, slotIndex) {
  const r = slotRect(slotIndex);
  const targetX = r.x + r.w / 2;
  const laneY = laneYForRow(r.row);
  let seamX = LANE_X[0];
  for (const x of LANE_X) if (Math.abs(x - targetX) < Math.abs(seamX - targetX)) seamX = x;
  guest.path = [
    { x: seamX, y: guest.y },
    { x: seamX, y: laneY },
    { x: targetX, y: laneY },
    { x: targetX + world.rng.range(-30, 30), y: r.y + r.h - 12 },
  ];
  guest.slotIndex = slotIndex;
  guest.state = 'walking';
}

function routeHome(world, guest) {
  const home = dockSpawnPoint(world);
  guest.path = [
    { x: guest.x, y: laneYForRow(Math.min(2, Math.max(0, Math.floor((guest.y - 70) / 164)))) },
    { x: home.x, y: laneYForRow(Math.min(2, Math.max(0, Math.floor((guest.y - 70) / 164)))) },
    { x: home.x, y: home.y },
  ];
  guest.state = 'leaving';
  guest.slotIndex = -1;
}

function pickBuilding(world, guest) {
  const options = [];
  for (let i = 0; i < world.slots.length; i += 1) {
    const slot = world.slots[i];
    if (!isOpen(world, slot) || slot.buildingId === 'dock') continue;
    if (i === guest.lastSlot) continue;
    const serves = { noodle: 16, sleep: 10, arcade: 14, garden: 8 }[slot.buildingId] || 8;
    options.push({ i, weight: serves * levelMul(slot.level) });
  }
  if (options.length === 0) return -1;
  let total = 0;
  for (const o of options) total += o.weight;
  let roll = world.rng.next() * total;
  for (const o of options) {
    roll -= o.weight;
    if (roll <= 0) return o.i;
  }
  return options[options.length - 1].i;
}

export function spawnGuests(world, dt) {
  const perSecond = dailyDemand(world) / DAY_SECONDS;
  world.spawnDebt += perSecond * dt;
  while (world.spawnDebt >= 1 && world.guests.length < MAX_GUESTS) {
    world.spawnDebt -= 1;
    const at = dockSpawnPoint(world);
    const guest = {
      x: at.x + world.rng.range(-14, 14),
      y: at.y,
      path: [],
      state: 'walking',
      slotIndex: -1,
      lastSlot: -1,
      timer: 0,
      visitsLeft: world.rng.int(1, 2),
      speed: world.rng.range(55, 85),
      color: world.rng.pick(GUEST_COLORS),
      bob: world.rng.range(0, 6),
    };
    world.guests.push(guest);
    world.arrivedToday += 1;
    const dockIndex = world.slots.findIndex((s) => s.buildingId === 'dock');
    if (dockIndex !== -1) {
      guest.dockFeeDue = true;
      routeTo(world, guest, dockIndex);
    } else {
      const target = pickBuilding(world, guest);
      if (target === -1) routeHome(world, guest);
      else routeTo(world, guest, target);
    }
  }
  if (world.spawnDebt > 3) world.spawnDebt = 3;
}

function moveAlong(guest, dt) {
  if (guest.path.length === 0) return true;
  const target = guest.path[0];
  const dx = target.x - guest.x;
  const dy = target.y - guest.y;
  const dist = Math.hypot(dx, dy);
  const step = guest.speed * dt;
  if (dist <= step) {
    guest.x = target.x;
    guest.y = target.y;
    guest.path.shift();
    return guest.path.length === 0;
  }
  guest.x += (dx / dist) * step;
  guest.y += (dy / dist) * step;
  return false;
}

export function stepGuests(world, dt, frozen) {
  syncCrew(world);
  stepCrew(world, dt);
  if (frozen) return;
  const coverage = staffCoverage(world);
  const power = powerState(world);
  for (const guest of world.guests) {
    guest.bob += dt * 6;
    if (guest.state === 'walking') {
      if (moveAlong(guest, dt)) {
        guest.state = 'serving';
        const queue = world.guests.filter((g) => g.state === 'serving' && g.slotIndex === guest.slotIndex).length;
        guest.timer = (1.4 + queue * 0.5) / Math.max(0.25, coverage * power.efficiency);
      }
    } else if (guest.state === 'serving') {
      guest.timer -= dt;
      if (guest.timer <= 0) {
        const slot = world.slots[guest.slotIndex];
        if (guest.dockFeeDue) {
          guest.dockFeeDue = false;
          const fee = serveGuest(world, guest.slotIndex, guest.x, guest.y - 18);
          if (fee > 0 && !guest.counted) { guest.counted = true; world.servedGuestsToday += 1; }
          const target = pickBuilding(world, guest);
          if (target === -1) routeHome(world, guest);
          else routeTo(world, guest, target);
        } else {
          const paid = serveGuest(world, guest.slotIndex, guest.x, guest.y - 18);
          if (paid === 0) world.leftUnhappyToday += 1;
          if (paid > 0 && !guest.counted) { guest.counted = true; world.servedGuestsToday += 1; }
          guest.lastSlot = guest.slotIndex;
          guest.visitsLeft -= 1;
          const target = guest.visitsLeft > 0 ? pickBuilding(world, guest) : -1;
          if (target === -1) routeHome(world, guest);
          else routeTo(world, guest, target);
        }
        if (slot && slot.buildingId === 'dock' && guest.state === 'serving') routeHome(world, guest);
      }
    } else if (guest.state === 'leaving') {
      if (moveAlong(guest, dt)) guest.done = true;
    }
  }
  world.guests = world.guests.filter((g) => !g.done);
}

function syncCrew(world) {
  while (world.crew.length < world.staff) {
    const i = world.crew.length;
    world.crew.push({ x: 100 + i * 30, y: 560, tx: 100 + i * 30, ty: 560, timer: i * 0.7, name: CREW_NAMES[i % CREW_NAMES.length] });
  }
  while (world.crew.length > world.staff) world.crew.pop();
}

function stepCrew(world, dt) {
  const built = [];
  for (let i = 0; i < world.slots.length; i += 1) if (world.slots[i].buildingId) built.push(i);
  for (const member of world.crew) {
    member.timer -= dt;
    const dx = member.tx - member.x;
    const dy = member.ty - member.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 4) {
      member.x += (dx / dist) * 60 * dt;
      member.y += (dy / dist) * 60 * dt;
    } else if (member.timer <= 0) {
      member.timer = world.rng.range(1.5, 4);
      if (built.length > 0) {
        const r = slotRect(world.rng.pick(built));
        member.tx = r.x + world.rng.range(24, r.w - 24);
        member.ty = r.y + r.h - 14;
      } else {
        member.tx = world.rng.range(60, 820);
        member.ty = 560;
      }
    }
  }
}

export function guestsAt(world, slotIndex) {
  return world.guests.filter((g) => g.slotIndex === slotIndex && g.state !== 'leaving').length;
}
