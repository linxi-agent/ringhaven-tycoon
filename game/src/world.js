// The tycoon simulation: money, days, demand, power, stock, staff, reputation,
// daily events and the ledger. Pure logic with no DOM, so node tests can play whole seasons.
import {
  BASE_POWER, BUILDINGS, DAY_SECONDS, DEMOLISH_REFUND, EVENTS, PRICE_TIERS,
  SEASON_DAYS, SLOT_COLS, SLOT_ROWS, STAFF_WAGE, START_MONEY, STOCK_BATCH,
  STOCK_PRICE, WIN_NET_WORTH, buildingById, incomeMul, levelMul, upgradeCost,
} from './config.js';
import { makeRng } from './random.js';
import { spawnGuests, stepGuests } from './customers.js';

export function createWorld(seed) {
  const rng = makeRng(seed);
  const slots = [];
  for (let i = 0; i < SLOT_COLS * SLOT_ROWS; i += 1) {
    slots.push({ buildingId: null, level: 0, servedToday: 0, servedTotal: 0, earnedTotal: 0 });
  }
  return {
    rng,
    money: START_MONEY,
    day: 1,
    dayTime: 0, // 0..1 through the current day
    slots,
    staff: 1,
    priceTier: 1,
    stock: 12,
    reputation: 52,
    guests: [],
    crew: [],
    fx: [], // floating coin texts {x, y, text, t, ttl, color}
    spawnDebt: 0,
    arrivedToday: 0,
    servedToday: 0, // paid services (a guest can buy twice)
    servedGuestsToday: 0, // distinct guests who paid at least once
    leftUnhappyToday: 0,
    incomeToday: 0,
    stockSpendToday: 0,
    incomeByBuilding: {},
    history: [], // {day, income, expenses, net}
    totals: { income: 0, expenses: 0, guests: 0, built: 0 },
    event: null,
    nextEventIn: 3,
    over: null, // {win, reason}
    message: 'Build a Docking Bay and a Noodle Bar to open for business!',
    messageT: 6,
  };
}

export function slotRect(index) {
  const col = index % SLOT_COLS;
  const row = Math.floor(index / SLOT_COLS);
  return { x: 16 + col * 176, y: 70 + row * 164, w: 168, h: 156, col, row };
}

export function builtSlots(world) {
  return world.slots.filter((s) => s.buildingId);
}

export function powerState(world) {
  let capacity = BASE_POWER;
  let used = 0;
  for (const slot of world.slots) {
    if (!slot.buildingId) continue;
    const def = buildingById(slot.buildingId);
    if (def.power < 0) capacity += Math.round(-def.power * levelMul(slot.level));
    else used += def.power + (slot.level === 3 ? 1 : 0);
  }
  if (world.event && world.event.def.powerMul) capacity = Math.floor(capacity * world.event.def.powerMul);
  const efficiency = used <= capacity ? 1 : Math.max(0.3, capacity / used);
  return { capacity, used, efficiency, brownout: used > capacity };
}

export function staffNeeded(world) {
  let need = 0;
  for (const slot of world.slots) {
    if (!slot.buildingId) continue;
    need += slot.level === 3 ? 2 : 1;
  }
  return need;
}

export function staffCoverage(world) {
  const need = staffNeeded(world);
  if (need === 0) return 1;
  return Math.max(0.25, Math.min(1, world.staff / need));
}

// Guests a module can serve per day: upgrades and crew coverage raise throughput,
// so demand past capacity turns into queues and unhappy departures instead of free money.
export function capacityOf(world, slot) {
  if (!slot.buildingId) return 0;
  const def = buildingById(slot.buildingId);
  if (def.serves === 0) return Infinity; // docks charge every arrival
  return Math.max(1, Math.round(def.serves * levelMul(slot.level) * staffCoverage(world)));
}

export function isOpen(world, slot) {
  if (!slot.buildingId) return false;
  if (slot.buildingId === 'noodle' && world.stock <= 0) return false;
  if (slot.buildingId === 'solar') return false; // power plant, no guests
  if (slot.servedToday >= capacityOf(world, slot)) return false;
  return true;
}

export function dailyDemand(world) {
  let dockGuests = 0;
  for (const slot of world.slots) {
    if (slot.buildingId === 'dock') dockGuests += 12 * levelMul(slot.level);
  }
  const tier = PRICE_TIERS[world.priceTier];
  const repFactor = 0.55 + (world.reputation / 100) * 0.9;
  const eventMul = world.event && world.event.def.demandMul ? world.event.def.demandMul : 1;
  return (5 + dockGuests) * repFactor * tier.demandMul * eventMul;
}

export function netWorth(world) {
  let value = world.money;
  for (const slot of world.slots) {
    if (!slot.buildingId) continue;
    value += Math.round(buildingById(slot.buildingId).cost * levelMul(slot.level) * 0.55);
  }
  return value;
}

function say(world, text) {
  world.message = text;
  world.messageT = 5;
}

export function buildAt(world, index, buildingId) {
  const slot = world.slots[index];
  const def = buildingById(buildingId);
  if (!slot || !def || slot.buildingId || world.over) return false;
  if (world.money < def.cost) { say(world, `Not enough credits for a ${def.name} (${def.cost}).`); return false; }
  world.money -= def.cost;
  slot.buildingId = buildingId;
  slot.level = 1;
  slot.servedToday = 0;
  world.totals.built += 1;
  say(world, `${def.name} built! ${def.blurb}.`);
  return true;
}

export function upgradeAt(world, index) {
  const slot = world.slots[index];
  if (!slot || !slot.buildingId || slot.level >= 3 || world.over) return false;
  const def = buildingById(slot.buildingId);
  const cost = upgradeCost(def, slot.level);
  if (world.money < cost) { say(world, `Upgrade needs ${cost} credits.`); return false; }
  world.money -= cost;
  slot.level += 1;
  say(world, `${def.name} upgraded to level ${slot.level}!`);
  return true;
}

export function demolishAt(world, index) {
  const slot = world.slots[index];
  if (!slot || !slot.buildingId || world.over) return false;
  const def = buildingById(slot.buildingId);
  const refund = Math.round(def.cost * levelMul(slot.level) * DEMOLISH_REFUND);
  world.money += refund;
  say(world, `${def.name} demolished. Refund +${refund} credits.`);
  slot.buildingId = null;
  slot.level = 0;
  return true;
}

export function hireStaff(world) {
  if (world.over || world.staff >= 20) return false;
  world.staff += 1;
  say(world, `Crew hired. ${world.staff} crew on the ring (wages ${world.staff * STAFF_WAGE}/day).`);
  return true;
}

export function fireStaff(world) {
  if (world.over || world.staff <= 0) return false;
  world.staff -= 1;
  say(world, `Crew reduced to ${world.staff}.`);
  return true;
}

export function setPriceTier(world, tierIndex) {
  if (world.over || tierIndex < 0 || tierIndex >= PRICE_TIERS.length) return false;
  world.priceTier = tierIndex;
  say(world, `Prices set to ${PRICE_TIERS[tierIndex].name}.`);
  return true;
}

export function stockUnitPrice(world) {
  const mul = world.event && world.event.def.stockMul ? world.event.def.stockMul : 1;
  return Math.max(1, Math.round(STOCK_PRICE * mul));
}

export function buyStock(world) {
  if (world.over) return false;
  const cost = stockUnitPrice(world) * STOCK_BATCH;
  if (world.money < cost) { say(world, `A stock batch costs ${cost} credits.`); return false; }
  world.money -= cost;
  world.stock += STOCK_BATCH;
  world.stockSpendToday += cost;
  say(world, `Bought ${STOCK_BATCH} food crates for ${cost} credits.`);
  return true;
}

// A guest finished at a building: charge them, feed them, count it. Returns credits earned.
export function serveGuest(world, index, x, y) {
  const slot = world.slots[index];
  if (!slot || !isOpen(world, slot)) return 0;
  const def = buildingById(slot.buildingId);
  const tier = PRICE_TIERS[world.priceTier];
  const power = powerState(world);
  let pay = def.income * incomeMul(slot.level) * tier.priceMul * power.efficiency;
  if (slot.buildingId === 'noodle') {
    if (world.stock < 0.25) return 0;
    world.stock -= 0.25;
    if (world.event && world.event.def.noodleMul) pay *= world.event.def.noodleMul;
  }
  if (world.event && world.event.def.vipMul && world.priceTier === 2) pay *= world.event.def.vipMul;
  pay = Math.max(1, Math.round(pay * world.rng.range(0.85, 1.2)));
  world.money += pay;
  world.incomeToday += pay;
  world.totals.income += pay;
  world.incomeByBuilding[slot.buildingId] = (world.incomeByBuilding[slot.buildingId] || 0) + pay;
  slot.servedToday += 1;
  slot.servedTotal += 1;
  slot.earnedTotal += pay;
  world.servedToday += 1;
  world.totals.guests += 1;
  world.fx.push({ x, y, text: `+${pay}`, t: 0, ttl: 1.1, color: '#ffd23e' });
  return pay;
}

function settleDay(world) {
  let upkeep = 0;
  let gardenYield = 0;
  for (const slot of world.slots) {
    if (!slot.buildingId) continue;
    const def = buildingById(slot.buildingId);
    upkeep += Math.round(def.upkeep * (1 + 0.3 * (slot.level - 1)));
    if (slot.buildingId === 'garden') gardenYield += Math.round(6 * levelMul(slot.level));
  }
  const wages = world.staff * STAFF_WAGE;
  const expenses = wages + upkeep + world.stockSpendToday;
  world.money -= wages + upkeep;
  world.totals.expenses += expenses;
  world.stock += gardenYield;
  const net = world.incomeToday - expenses;
  world.history.push({ day: world.day, income: world.incomeToday, expenses, net });

  // Reputation: happy guests, stocked shelves and steady power pull it up; the opposite drags it down.
  const arrived = Math.max(1, world.arrivedToday);
  const servedRatio = world.servedGuestsToday / arrived;
  const power = powerState(world);
  const types = new Set(builtSlots(world).map((s) => s.buildingId)).size;
  let drift = (servedRatio - 0.72) * 16 + PRICE_TIERS[world.priceTier].repDrift;
  if (power.brownout) drift -= 3;
  if (world.stock <= 0 && builtSlots(world).some((s) => s.buildingId === 'noodle')) drift -= 3;
  if (types >= 4) drift += 1.2;
  if (staffCoverage(world) < 0.6 && staffNeeded(world) > 0) drift -= 2;
  world.reputation = Math.max(0, Math.min(100, world.reputation + Math.max(-8, Math.min(8, drift))));

  world.fx.push({ x: 640, y: 300, text: `Day ${world.day} net ${net >= 0 ? '+' : ''}${net}`, t: 0, ttl: 2.2, color: net >= 0 ? '#5fce6e' : '#ef5d5d', big: true });

  world.incomeToday = 0;
  world.stockSpendToday = 0;
  world.arrivedToday = 0;
  world.servedToday = 0;
  world.servedGuestsToday = 0;
  world.leftUnhappyToday = 0;
  for (const slot of world.slots) slot.servedToday = 0;

  if (world.event) {
    world.event.daysLeft -= 1;
    if (world.event.daysLeft <= 0) world.event = null;
  }
  world.nextEventIn -= 1;
  if (!world.event && world.nextEventIn <= 0) {
    const def = world.rng.pick(EVENTS);
    world.event = { def, daysLeft: def.days };
    world.nextEventIn = world.rng.int(3, 5);
    say(world, def.text);
  }

  if (world.money < 0) {
    world.over = { win: false, reason: 'Bankrupt! The ring creditors took the station.' };
    return;
  }
  if (world.day >= SEASON_DAYS) {
    const worth = netWorth(world);
    world.over = worth >= WIN_NET_WORTH
      ? { win: true, reason: `Tycoon! Net worth ${worth} beats the ${WIN_NET_WORTH} goal.` }
      : { win: false, reason: `Season over. Net worth ${worth} missed the ${WIN_NET_WORTH} goal.` };
    return;
  }
  world.day += 1;
}

// Advance the simulation by dt sim-seconds (already scaled by game speed in main).
export function stepWorld(world, dt) {
  if (world.over) {
    stepGuests(world, dt, true);
    ageFx(world, dt);
    return;
  }
  world.dayTime += dt / DAY_SECONDS;
  spawnGuests(world, dt);
  stepGuests(world, dt, false);
  ageFx(world, dt);
  if (world.messageT > 0) world.messageT -= dt;
  while (world.dayTime >= 1) {
    world.dayTime -= 1;
    settleDay(world);
    if (world.over) break;
  }
}

function ageFx(world, dt) {
  for (const f of world.fx) f.t += dt;
  world.fx = world.fx.filter((f) => f.t < f.ttl);
}

export { BUILDINGS, WIN_NET_WORTH };
