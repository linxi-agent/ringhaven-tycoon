// Seeded random source: the same seed always replays the same season,
// which keeps screenshot scenes and balance tests reproducible.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  }
  return {
    next,
    range(min, max) { return min + next() * (max - min); },
    int(min, max) { return min + Math.floor(next() * (max - min + 1)); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    chance(p) { return next() < p; },
  };
}

export function seedFromQuery(search) {
  const match = /[?&]seed=(\d+)/.exec(search || '');
  return match ? Number(match[1]) : 20261203;
}
