// Ringhaven Tycoon balance: every price, cost and rate the economy uses lives here,
// so tuning the game means editing this one file.
export const VIEW = { width: 1280, height: 720 };
export const SEASON_DAYS = 30;
export const DAY_SECONDS = 22; // one in-game day at 1x speed
export const START_MONEY = 620;
export const WIN_NET_WORTH = 14000;
export const SLOT_COLS = 5;
export const SLOT_ROWS = 3;
export const STAFF_WAGE = 7; // per crew member per day
export const STOCK_PRICE = 4; // per food crate
export const STOCK_BATCH = 10; // crates per buy-stock click
export const BASE_POWER = 10; // station core power before solar arrays
export const DEMOLISH_REFUND = 0.4;

// Building catalogue. income: credits per guest served at level 1 (before price tier).
// upkeep: credits per day. power: draw (solar gives instead). serves: guests per day at level 1.
export const BUILDINGS = [
  { id: 'dock',   name: 'Docking Bay',   cost: 140, upkeep: 6,  power: 2,  income: 3,  serves: 0,  color: '#39c2d7', dark: '#17667a', blurb: 'Ships land here: +12 guests/day' },
  { id: 'noodle', name: 'Noodle Bar',    cost: 90,  upkeep: 4,  power: 1,  income: 9,  serves: 16, color: '#f59e42', dark: '#8a5216', blurb: 'Sells meals, eats 1 crate / 4 guests' },
  { id: 'sleep',  name: 'Sleep Pods',    cost: 170, upkeep: 8,  power: 2,  income: 16, serves: 10, color: '#9a7bff', dark: '#4d3796', blurb: 'Beds for tired travellers' },
  { id: 'arcade', name: 'Arcade Dome',   cost: 110, upkeep: 5,  power: 2,  income: 11, serves: 14, color: '#ef5da8', dark: '#8a2a5d', blurb: 'Games guests queue for' },
  { id: 'garden', name: 'Hydro Garden',  cost: 100, upkeep: 3,  power: 1,  income: 5,  serves: 8,  color: '#5fce6e', dark: '#256b32', blurb: 'Grows +6 food crates/day' },
  { id: 'solar',  name: 'Solar Array',   cost: 120, upkeep: 2,  power: -8, income: 0,  serves: 0,  color: '#ffd23e', dark: '#8a6d12', blurb: 'Feeds +8 power to the ring' },
];

export const PRICE_TIERS = [
  { id: 'cheap',   name: 'Cheap',   priceMul: 0.7,  demandMul: 1.3,  repDrift: 0.6 },
  { id: 'normal',  name: 'Normal',  priceMul: 1.0,  demandMul: 1.0,  repDrift: 0 },
  { id: 'premium', name: 'Premium', priceMul: 1.45, demandMul: 0.66, repDrift: -0.8 },
];

// Daily events: demandMul scales guest arrivals, the rest bend one part of the economy.
export const EVENTS = [
  { id: 'surge',   name: 'Tourist Surge',   days: 2, demandMul: 1.6,  text: 'Tourist Surge! Guest ships are queueing to dock.' },
  { id: 'craze',   name: 'Noodle Craze',    days: 2, noodleMul: 2.0,  text: 'Noodle Craze! Everyone wants a bowl. Stock up!' },
  { id: 'storm',   name: 'Solar Storm',     days: 2, powerMul: 0.55,  text: 'Solar Storm! Power output is down — watch brownouts.' },
  { id: 'quiet',   name: 'Quiet Drift',     days: 2, demandMul: 0.6,  text: 'Quiet Drift. Few ships pass this way for now.' },
  { id: 'vip',     name: 'VIP Visit',       days: 2, vipMul: 1.8,     text: 'VIP Visit! Wealthy guests pay Premium prices happily.' },
  { id: 'supply',  name: 'Supply Discount', days: 3, stockMul: 0.5,   text: 'Supply Discount! Food crates are half price.' },
];

export function buildingById(id) {
  return BUILDINGS.find((b) => b.id === id) || null;
}

// Level scaling: an upgrade costs 65% of the build price (level 2) then 105% (level 3).
export function upgradeCost(building, level) {
  return Math.round(building.cost * (level === 1 ? 0.65 : 1.05));
}
export function levelMul(level) {
  return level === 1 ? 1 : level === 2 ? 1.65 : 2.4;
}

// Income per guest grows more gently than capacity, so upgrades mainly buy throughput.
export function incomeMul(level) {
  return level === 1 ? 1 : level === 2 ? 1.4 : 1.9;
}
