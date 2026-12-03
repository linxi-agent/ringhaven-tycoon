// All canvas drawing: the station deck, buildings with distinct silhouettes, guests and crew,
// the money/day HUD strip, build menu, ledger, title screen and the season profit report.
import { BUILDINGS, PRICE_TIERS, SEASON_DAYS, STAFF_WAGE, WIN_NET_WORTH, buildingById, levelMul, upgradeCost } from './config.js';
import { guestsAt } from './customers.js';
import { isOpen, netWorth, powerState, slotRect, staffCoverage, staffNeeded, stockUnitPrice } from './world.js';
import { makeRng } from './random.js';

export const PANEL_X = 896;
const INK = '#eaf0ff';
const MUTED = '#93a5cc';
const PANEL = '#121a33';
const PANEL_EDGE = '#2a3a66';
const GOLD = '#ffd23e';
const GREEN = '#5fce6e';
const RED = '#ef5d5d';

const starRng = makeRng(4242);
const STARS = [];
for (let i = 0; i < 130; i += 1) STARS.push({ x: starRng.range(0, 1280), y: starRng.range(0, 720), r: starRng.range(0.6, 1.9), tw: starRng.range(0, 6) });

// Button geometry shared with input.js so clicks land where the art says they do.
export function buildCardRect(i) { return { x: 904, y: 96 + i * 56, w: 352, h: 50 }; }
export const UPGRADE_RECT = { x: 904, y: 468, w: 172, h: 34 };
export const DEMOLISH_RECT = { x: 1084, y: 468, w: 172, h: 34 };
export const HIRE_RECT = { x: 1112, y: 512, w: 66, h: 26 };
export const FIRE_RECT = { x: 1186, y: 512, w: 66, h: 26 };
export function priceRect(i) { return { x: 904 + i * 120, y: 544, w: 112, h: 28 }; }
export const STOCK_RECT = { x: 904, y: 578, w: 352, h: 28 };
export function speedRect(i) { return { x: 16 + i * 78, y: 632, w: 70, h: 32 }; }
export const CREW_RECT = { x: 340, y: 632, w: 130, h: 32 };
export const SOUND_RECT = { x: 478, y: 632, w: 110, h: 32 };
export const START_RECT = { x: 490, y: 512, w: 300, h: 58 };
export const AGAIN_RECT = { x: 490, y: 612, w: 300, h: 54 };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function button(ctx, rect, label, active, danger = false) {
  ctx.fillStyle = active ? '#2f5fd0' : danger ? '#4a2430' : '#1d2a4d';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 7);
  ctx.fill();
  ctx.strokeStyle = active ? '#7fa8ff' : PANEL_EDGE;
  ctx.lineWidth = active ? 2 : 1.2;
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 5, 14, INK, 'center');
}

function drawSpace(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, '#0a1130');
  grad.addColorStop(1, '#05081a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);
  for (const s of STARS) {
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 1.5 + s.tw);
    ctx.fillStyle = '#cfe0ff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // A banded planet rising behind the ring, bottom left.
  const px = 120; const py = 760; const pr = 210;
  const planet = ctx.createRadialGradient(px - 60, py - 80, 20, px, py, pr);
  planet.addColorStop(0, '#7fb2e8');
  planet.addColorStop(0.6, '#3d6fb4');
  planet.addColorStop(1, '#1c3a66');
  ctx.fillStyle = planet;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,200,255,0.35)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(px, py - 6, pr + 70, 34, -0.18, 0, Math.PI * 2);
  ctx.stroke();
}

function drawBuildingArt(ctx, def, r, level, time) {
  const cx = r.x + r.w / 2;
  const base = r.y + 112;
  ctx.save();
  if (def.id === 'dock') {
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, base - 6, 52, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#dfe9ff';
    ctx.beginPath();
    ctx.moveTo(cx, base - 62);
    ctx.lineTo(cx + 16, base - 22);
    ctx.lineTo(cx - 16, base - 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.fillRect(cx - 26, base - 30, 10, 12);
    ctx.fillRect(cx + 16, base - 30, 10, 12);
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = Math.sin(time * 4 + i * 1.7) > 0 ? GOLD : '#5a4a12';
      ctx.beginPath();
      ctx.arc(cx - 42 + i * 28, base - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.id === 'noodle') {
    ctx.fillStyle = def.color;
    for (let i = 0; i < 5; i += 1) ctx.fillRect(cx - 50 + i * 20, base - 66, 10, 12);
    ctx.fillStyle = def.dark;
    ctx.fillRect(cx - 52, base - 54, 104, 8);
    ctx.fillStyle = '#e8dcc8';
    ctx.fillRect(cx - 44, base - 30, 88, 10);
    ctx.strokeStyle = '#fff2d9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, base - 30, 20, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 9, base - 44);
      ctx.quadraticCurveTo(cx + i * 9 + 4, base - 54, cx + i * 9, base - 62 - Math.sin(time * 3 + i) * 2);
      ctx.stroke();
    }
  } else if (def.id === 'sleep') {
    for (let i = 0; i < 3; i += 1) {
      const x = cx - 54 + i * 38;
      ctx.fillStyle = def.dark;
      rr(ctx, x, base - 58, 30, 50, 12);
      ctx.fill();
      ctx.fillStyle = def.color;
      rr(ctx, x + 4, base - 54, 22, 20, 8);
      ctx.fill();
    }
    text(ctx, 'z z', cx + 44, base - 58, 15, '#cdbfff', 'center');
  } else if (def.id === 'arcade') {
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, base - 8, 48, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = def.dark;
    ctx.fillRect(cx - 48, base - 10, 96, 6);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    const sx = cx; const sy = base - 42;
    for (let i = 0; i < 10; i += 1) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? 15 : 6.5;
      const x = sx + Math.cos(ang) * rad;
      const y = sy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffb3d9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 28, base - 12);
    ctx.lineTo(cx - 34, base - 28);
    ctx.stroke();
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(cx - 34, base - 30, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.id === 'garden') {
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, base - 6, 50, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 50, base - 6);
    ctx.lineTo(cx + 50, base - 6);
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      const x = cx - 36 + i * 24;
      ctx.strokeStyle = def.dark;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, base - 8);
      ctx.lineTo(x, base - 26);
      ctx.stroke();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(x - 5, base - 30, 6, 0, Math.PI * 2);
      ctx.arc(x + 5, base - 30, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.id === 'solar') {
    ctx.strokeStyle = '#8fa8d8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, base);
    ctx.lineTo(cx, base - 34);
    ctx.stroke();
    ctx.save();
    ctx.translate(cx, base - 44);
    ctx.rotate(-0.22);
    ctx.fillStyle = '#2456a8';
    ctx.fillRect(-52, -20, 104, 40);
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(-52, -20, 104, 40);
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-52 + i * 26, -20);
      ctx.lineTo(-52 + i * 26, 20);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-52, 0);
    ctx.lineTo(52, 0);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(cx + 58, base - 66, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (level >= 2) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r.x + 14, base + 4);
    ctx.lineTo(r.x + 14, base - 30);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(r.x + 14, base - 34, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (level >= 3) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, base - 70, 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSlot(ctx, world, index, ui, time) {
  const r = slotRect(index);
  const slot = world.slots[index];
  const power = powerState(world);
  ctx.fillStyle = '#182448';
  rr(ctx, r.x, r.y, r.w, r.h, 10);
  ctx.fill();
  ctx.strokeStyle = ui.selectedSlot === index ? GOLD : PANEL_EDGE;
  ctx.lineWidth = ui.selectedSlot === index ? 3 : 1.5;
  ctx.stroke();
  if (!slot.buildingId) {
    ctx.strokeStyle = ui.hoverSlot === index ? '#7fa8ff' : '#3d548f';
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 2;
    rr(ctx, r.x + 10, r.y + 10, r.w - 20, r.h - 20, 8);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'EMPTY SLOT', r.x + r.w / 2, r.y + 66, 17, MUTED, 'center');
    text(ctx, `Plot ${index + 1}`, r.x + r.w / 2, r.y + 88, 13, '#5f74a8', 'center', 'normal');
    if (ui.selectedBuilding) {
      const def = buildingById(ui.selectedBuilding);
      const afford = world.money >= def.cost;
      text(ctx, afford ? `Build ${def.name}` : `Need ${def.cost} cr`, r.x + r.w / 2, r.y + 118, 14, afford ? GREEN : RED, 'center');
      text(ctx, `${def.cost} cr`, r.x + r.w / 2, r.y + 138, 14, afford ? GOLD : RED, 'center');
    } else {
      text(ctx, 'Pick a building →', r.x + r.w / 2, r.y + 118, 13, '#5f74a8', 'center', 'normal');
    }
    return;
  }
  const def = buildingById(slot.buildingId);
  ctx.fillStyle = def.dark;
  rr(ctx, r.x + 2, r.y + 2, r.w - 4, 30, 8);
  ctx.fill();
  text(ctx, def.name.toUpperCase(), r.x + 10, r.y + 22, 15, '#ffffff');
  for (let i = 0; i < slot.level; i += 1) {
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(r.x + r.w - 14 - i * 14, r.y + 16, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  drawBuildingArt(ctx, def, r, slot.level, time);
  const open = isOpen(world, slot);
  const dimmed = power.brownout && def.power > 0;
  if (dimmed) {
    ctx.fillStyle = 'rgba(5,8,20,0.45)';
    rr(ctx, r.x + 2, r.y + 34, r.w - 4, r.h - 36, 8);
    ctx.fill();
    text(ctx, 'LOW POWER', r.x + r.w / 2, r.y + 62, 14, GOLD, 'center');
  }
  if (slot.buildingId === 'noodle' && world.stock <= 0) {
    ctx.fillStyle = 'rgba(90,16,16,0.85)';
    rr(ctx, r.x + 34, r.y + 48, r.w - 68, 24, 6);
    ctx.fill();
    text(ctx, 'NO STOCK', r.x + r.w / 2, r.y + 65, 14, '#ffd9d9', 'center');
  }
  ctx.fillStyle = 'rgba(7,11,29,0.75)';
  rr(ctx, r.x + 6, r.y + r.h - 30, r.w - 12, 24, 6);
  ctx.fill();
  const queue = guestsAt(world, index);
  const foot = def.id === 'solar'
    ? `+${Math.round(8 * levelMul(slot.level))} power`
    : def.id === 'garden'
      ? `${slot.servedToday} guests · +${Math.round(6 * levelMul(slot.level))} crates/day`
      : `${slot.servedToday} guests today${queue > 0 ? ` · ${queue} here` : ''}`;
  text(ctx, foot, r.x + r.w / 2, r.y + r.h - 13, 12.5, open || def.id === 'solar' ? INK : MUTED, 'center');
}

function drawPeople(ctx, world, time) {
  for (const member of world.crew) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(member.x, member.y + 9, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2762e';
    ctx.beginPath();
    ctx.arc(member.x, member.y, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(member.x, member.y - 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const guest of world.guests) {
    const bobY = Math.sin(guest.bob) * 1.6;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(guest.x, guest.y + 9, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = guest.color;
    ctx.beginPath();
    ctx.arc(guest.x, guest.y + bobY, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,240,255,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(guest.x, guest.y - 3 + bobY, 5, 0, Math.PI * 2);
    ctx.stroke();
    if (guest.state === 'serving') {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(guest.x + 9, guest.y - 10 + bobY, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const f of world.fx) {
    const rise = f.t * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.ttl);
    text(ctx, f.text, f.x, f.y - rise, f.big ? 26 : 16, f.color, 'center');
    ctx.globalAlpha = 1;
  }
  void time;
}

function hudCell(ctx, label, value, x, color = INK) {
  text(ctx, label, x, 18, 10.5, MUTED);
  text(ctx, value, x, 44, 21, color);
}

function drawHud(ctx, world) {
  ctx.fillStyle = 'rgba(10,16,38,0.95)';
  ctx.fillRect(0, 0, 1280, 56);
  ctx.fillStyle = PANEL_EDGE;
  ctx.fillRect(0, 56, 1280, 2);
  text(ctx, 'RINGHAVEN', 16, 26, 21, '#ffffff');
  text(ctx, 'TYCOON', 16, 47, 15, GOLD);
  const power = powerState(world);
  hudCell(ctx, 'MONEY', `${Math.floor(world.money)} cr`, 300, world.money < 0 ? RED : GOLD);
  hudCell(ctx, 'DAY', `${world.day} / ${SEASON_DAYS}`, 452);
  ctx.fillStyle = '#24335e';
  rr(ctx, 452, 48, 120, 5, 2);
  ctx.fill();
  ctx.fillStyle = '#7fa8ff';
  rr(ctx, 452, 48, 120 * Math.min(1, world.dayTime), 5, 2);
  ctx.fill();
  hudCell(ctx, 'GUESTS TODAY', `${world.servedGuestsToday} served`, 612);
  const stars = Math.round(world.reputation / 20);
  hudCell(ctx, 'REPUTATION', '★'.repeat(stars) + '☆'.repeat(5 - stars), 772, GOLD);
  hudCell(ctx, 'FOOD STOCK', `${Math.floor(world.stock)} crates`, 952, world.stock <= 0 ? RED : INK);
  hudCell(ctx, 'POWER', `${power.used} / ${power.capacity}`, 1108, power.brownout ? RED : INK);
}

function drawBuildMenu(ctx, world, ui) {
  panel(ctx, PANEL_X, 62, 368, 646);
  text(ctx, 'BUILD', 904, 88, 19, '#ffffff');
  text(ctx, 'keys 1–6, then click a plot', 1256, 88, 11.5, MUTED, 'right', 'normal');
  BUILDINGS.forEach((def, i) => {
    const r = buildCardRect(i);
    const afford = world.money >= def.cost;
    const selected = ui.selectedBuilding === def.id;
    ctx.fillStyle = selected ? '#24407c' : '#182448';
    rr(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fill();
    ctx.strokeStyle = selected ? GOLD : PANEL_EDGE;
    ctx.lineWidth = selected ? 2.5 : 1.2;
    ctx.stroke();
    ctx.fillStyle = def.color;
    rr(ctx, r.x + 8, r.y + 8, 34, 34, 7);
    ctx.fill();
    text(ctx, def.name.slice(0, 1), r.x + 25, r.y + 32, 19, '#0b1026', 'center');
    text(ctx, def.name, r.x + 52, r.y + 21, 16.5, INK);
    text(ctx, def.blurb, r.x + 52, r.y + 39, 11.5, MUTED, 'left', 'normal');
    text(ctx, `${def.cost} cr`, r.x + r.w - 8, r.y + 21, 16, afford ? GOLD : RED, 'right');
    const powerTxt = def.power < 0 ? `+${-def.power} power` : `${def.power} power`;
    text(ctx, `${def.upkeep}/day · ${powerTxt}`, r.x + r.w - 8, r.y + 39, 11, MUTED, 'right', 'normal');
  });

  // Selected plot panel.
  const slot = ui.selectedSlot >= 0 ? world.slots[ui.selectedSlot] : null;
  if (slot && slot.buildingId) {
    const def = buildingById(slot.buildingId);
    text(ctx, `${def.name} · Level ${slot.level}`, 904, 452, 15.5, INK);
    text(ctx, `earned ${slot.earnedTotal} cr · ${slot.servedTotal} guests`, 1256, 452, 11.5, MUTED, 'right', 'normal');
    if (slot.level < 3) button(ctx, UPGRADE_RECT, `Upgrade · ${upgradeCost(def, slot.level)} cr`, world.money >= upgradeCost(def, slot.level));
    else button(ctx, UPGRADE_RECT, 'Max level', false);
    button(ctx, DEMOLISH_RECT, `Demolish · +${Math.round(def.cost * levelMul(slot.level) * 0.4)} cr`, false, true);
  } else if (ui.selectedBuilding) {
    const def = buildingById(ui.selectedBuilding);
    text(ctx, `Building: ${def.name} — click an empty plot`, 904, 452, 14.5, GOLD);
    text(ctx, `${def.cost} cr · upkeep ${def.upkeep}/day`, 904, 488, 12.5, MUTED, 'left', 'normal');
  } else {
    text(ctx, 'Select a building, then click a plot to build.', 904, 452, 13.5, MUTED, 'left', 'normal');
    text(ctx, 'Click a built module to upgrade or demolish it.', 904, 472, 12.5, MUTED, 'left', 'normal');
  }

  // Crew, prices, stock.
  const need = staffNeeded(world);
  const coverage = Math.round(staffCoverage(world) * 100);
  text(ctx, `CREW ${world.staff} (need ${need}) · ${coverage}% cover · ${world.staff * STAFF_WAGE}/day`, 904, 530, 13.5, INK);
  button(ctx, HIRE_RECT, 'Hire +', false);
  button(ctx, FIRE_RECT, 'Fire −', false, true);
  PRICE_TIERS.forEach((tier, i) => {
    button(ctx, priceRect(i), `${tier.name} prices`, world.priceTier === i);
  });
  button(ctx, STOCK_RECT, `Buy 10 food crates · ${stockUnitPrice(world) * 10} cr  (stock ${Math.floor(world.stock)})`, false);

  // Ledger.
  text(ctx, 'LEDGER', 904, 632, 16, '#ffffff');
  let upkeep = 0;
  for (const s of world.slots) if (s.buildingId) upkeep += Math.round(buildingById(s.buildingId).upkeep * (1 + 0.3 * (s.level - 1)));
  const todayNet = world.incomeToday - world.staff * STAFF_WAGE - upkeep - world.stockSpendToday;
  text(ctx, `today +${world.incomeToday} in · net ${todayNet >= 0 ? '+' : ''}${todayNet}`, 1256, 632, 12.5, todayNet >= 0 ? GREEN : RED, 'right');
  const days = world.history.slice(-7);
  const maxAbs = Math.max(40, ...days.map((d) => Math.abs(d.net)));
  days.forEach((d, i) => {
    const x = 916 + i * 48;
    const h = Math.max(3, (Math.abs(d.net) / maxAbs) * 34);
    ctx.fillStyle = d.net >= 0 ? GREEN : RED;
    if (d.net >= 0) ctx.fillRect(x, 676 - h, 30, h);
    else ctx.fillRect(x, 676, 30, h);
    text(ctx, `D${d.day}`, x + 15, 696, 10.5, MUTED, 'center', 'normal');
  });
  ctx.strokeStyle = PANEL_EDGE;
  ctx.beginPath();
  ctx.moveTo(904, 676);
  ctx.lineTo(1256, 676);
  ctx.stroke();
  if (days.length === 0) text(ctx, 'Daily profit bars appear after day 1 settles.', 904, 662, 12, MUTED, 'left', 'normal');
}

function drawBottomStrip(ctx, world, ui) {
  panel(ctx, 16, 562, 872, 146);
  if (world.event) {
    ctx.fillStyle = '#4d3a08';
    rr(ctx, 26, 570, 852, 30, 7);
    ctx.fill();
    text(ctx, `⚠ ${world.event.def.name} — ${world.event.daysLeft} day${world.event.daysLeft === 1 ? '' : 's'} left`, 38, 591, 15, GOLD);
    text(ctx, world.event.def.text.replace(/^[^!]*!\s*/, ''), 870, 591, 12.5, '#ffe9a8', 'right', 'normal');
  } else {
    text(ctx, world.messageT > 0 ? world.message : 'Keep guests happy, shelves stocked and power steady.', 38, 591, 14.5, INK, 'left', 'normal');
  }
  const worth = netWorth(world);
  text(ctx, `GOAL net worth ${WIN_NET_WORTH} by day ${SEASON_DAYS}`, 26, 622, 13, MUTED);
  text(ctx, `now ${worth} cr`, 878, 622, 14, worth >= WIN_NET_WORTH ? GREEN : GOLD, 'right');
  ctx.fillStyle = '#24335e';
  rr(ctx, 26, 624, 852, 7, 3);
  ctx.fill();
  ctx.fillStyle = worth >= WIN_NET_WORTH ? GREEN : '#7fa8ff';
  rr(ctx, 26, 624, 852 * Math.max(0, Math.min(1, worth / WIN_NET_WORTH)), 7, 3);
  ctx.fill();
  const speeds = ['Pause', '1×', '2×', '4×'];
  speeds.forEach((label, i) => {
    const active = (i === 0 && ui.paused) || (i > 0 && !ui.paused && ui.speed === [1, 1, 2, 4][i]);
    button(ctx, speedRect(i), label, active);
  });
  button(ctx, CREW_RECT, ui.crewView ? 'Close crew view' : 'Crew & guests (C)', ui.crewView);
  button(ctx, SOUND_RECT, ui.muted ? 'Sound off (M)' : 'Sound on (M)', false);
  text(ctx, 'Mouse: build, upgrade, hire, set prices · Keys: 1–6 build · Space pause · Arrows+Enter plots · C crew · R restart', 26, 688, 12, MUTED, 'left', 'normal');
}

function drawCrewView(ctx, world) {
  ctx.fillStyle = 'rgba(5,8,20,0.72)';
  ctx.fillRect(0, 58, 1280, 662);
  panel(ctx, 250, 110, 780, 500);
  text(ctx, 'CREW & GUESTS', 282, 150, 24, '#ffffff');
  const need = staffNeeded(world);
  text(ctx, `${world.staff} crew · need ${need} · coverage ${Math.round(staffCoverage(world) * 100)}% · wages ${world.staff * STAFF_WAGE} cr/day (${STAFF_WAGE} each)`, 282, 176, 14.5, MUTED, 'left', 'normal');
  world.crew.forEach((member, i) => {
    const col = i < 10 ? 0 : 1;
    const x = 282 + col * 196;
    const y = 212 + (i % 10) * 26;
    ctx.fillStyle = '#f2762e';
    ctx.beginPath();
    ctx.arc(x + 8, y - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, member.name, x + 24, y, 15, INK);
    text(ctx, ['Host', 'Cook', 'Engineer', 'Cleaner'][i % 4], x + 92, y, 12.5, MUTED, 'left', 'normal');
  });
  if (world.crew.length === 0) text(ctx, 'No crew hired — you run the ring alone at 25% speed.', 282, 206, 14, RED, 'left', 'normal');
  const gx = 660;
  text(ctx, 'GUESTS NOW', gx, 206, 16, '#ffffff');
  let row = 0;
  world.slots.forEach((slot, i) => {
    if (!slot.buildingId || slot.buildingId === 'solar') return;
    const def = buildingById(slot.buildingId);
    const n = guestsAt(world, i);
    const y = 234 + row * 26;
    ctx.fillStyle = def.color;
    rr(ctx, gx, y - 13, 16, 16, 4);
    ctx.fill();
    text(ctx, def.name, gx + 24, y, 14, INK);
    text(ctx, `${n} here · ${slot.servedToday} today`, gx + 190, y, 13, MUTED, 'left', 'normal');
    row += 1;
  });
  const arrived = Math.max(1, world.arrivedToday);
  const happy = Math.round((world.servedGuestsToday / arrived) * 100);
  text(ctx, `Served today: ${world.servedGuestsToday} of ${world.arrivedToday} arrivals (${happy}%)`, 282, 560, 15, happy >= 62 ? GREEN : RED);
  text(ctx, 'Understaffed or browned-out modules serve slowly and guests leave unhappy.', 282, 586, 12.5, MUTED, 'left', 'normal');
}

function drawTitle(ctx, world, ui, time) {
  drawDeck(ctx, world, ui, time, true);
  ctx.fillStyle = 'rgba(5,8,20,0.62)';
  ctx.fillRect(0, 58, 1280, 662);
  text(ctx, 'RINGHAVEN TYCOON', 640, 170, 64, '#ffffff', 'center');
  text(ctx, 'Build a space-station empire in 30 days', 640, 206, 22, GOLD, 'center');
  panel(ctx, 340, 232, 600, 252);
  text(ctx, 'HOW TO PLAY', 640, 268, 19, '#ffffff', 'center');
  const lines = [
    '1 · Pick a building (keys 1–6), then click a plot to build it.',
    '2 · Docking Bays bring guests. Noodle Bars, Sleep Pods and',
    '     Arcade Domes earn their credits. Gardens grow food.',
    '3 · Watch power, food stock and crew — shortages hurt reputation.',
    '4 · Set prices, ride daily events, upgrade what earns most.',
    `Reach net worth ${WIN_NET_WORTH} by day ${SEASON_DAYS} to win. Go broke and the ring is lost.`,
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 640, 300 + i * 27, i === lines.length - 1 ? 14.5 : 15.5, i === lines.length - 1 ? GOLD : INK, 'center', i === lines.length - 1 ? 'bold' : 'normal');
  });
  button(ctx, START_RECT, 'START BUILDING  (Enter)', true);
  text(ctx, 'Mouse + keyboard · Space pauses · C crew view · M sound', 640, 606, 13, MUTED, 'center', 'normal');
}

function drawProfit(ctx, world) {
  ctx.fillStyle = 'rgba(5,8,20,0.78)';
  ctx.fillRect(0, 58, 1280, 662);
  panel(ctx, 290, 92, 700, 500);
  const win = world.over && world.over.win;
  text(ctx, win ? 'TYCOON! SEASON PROFIT' : 'SEASON PROFIT REPORT', 640, 142, 34, win ? GREEN : '#ffffff', 'center');
  text(ctx, world.over ? world.over.reason : '', 640, 170, 15, MUTED, 'center', 'normal');
  const net = world.totals.income - world.totals.expenses;
  text(ctx, `${net >= 0 ? '+' : ''}${net} cr`, 640, 228, 52, net >= 0 ? GREEN : RED, 'center');
  text(ctx, 'net profit over the season', 640, 252, 13.5, MUTED, 'center', 'normal');
  const rows = [
    ['Total income', `${world.totals.income} cr`],
    ['Total expenses', `${world.totals.expenses} cr`],
    ['Guests served', `${world.totals.guests}`],
    ['Modules built', `${world.totals.built}`],
    ['Final money', `${Math.floor(world.money)} cr`],
    ['Net worth', `${netWorth(world)} / ${WIN_NET_WORTH} cr`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 292 + i * 30;
    text(ctx, label, 380, y, 16, MUTED, 'left', 'normal');
    text(ctx, value, 900, y, 16, INK, 'right');
  });
  const entries = Object.entries(world.incomeByBuilding).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map((e) => e[1]));
  entries.slice(0, 4).forEach(([id, amount], i) => {
    const def = buildingById(id);
    const y = 486 + i * 24;
    text(ctx, def ? def.name : id, 380, y, 13.5, INK);
    ctx.fillStyle = def ? def.color : MUTED;
    ctx.fillRect(520, y - 11, 280 * (amount / max), 12);
    text(ctx, `${amount}`, 812, y, 13, GOLD);
  });
  button(ctx, AGAIN_RECT, 'PLAY AGAIN  (R)', true);
}

function drawDeck(ctx, world, ui, time, dimmed) {
  ctx.fillStyle = '#101a38';
  rr(ctx, 8, 62, 888, 500, 14);
  ctx.fill();
  ctx.strokeStyle = '#31457c';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 0; i < world.slots.length; i += 1) drawSlot(ctx, world, i, ui, time);
  drawPeople(ctx, world, time);
  if (dimmed) {
    ctx.fillStyle = 'rgba(5,8,20,0.25)';
    ctx.fillRect(8, 62, 888, 500);
  }
}

export function drawGame(ctx, world, ui) {
  drawSpace(ctx, ui.time);
  if (ui.screen === 'title') {
    drawTitle(ctx, world, ui, ui.time);
    drawHud(ctx, world);
    return;
  }
  drawDeck(ctx, world, ui, ui.time, false);
  drawBuildMenu(ctx, world, ui);
  drawBottomStrip(ctx, world, ui);
  drawHud(ctx, world);
  if (ui.crewView) drawCrewView(ctx, world);
  if (ui.screen === 'over') drawProfit(ctx, world);
}
