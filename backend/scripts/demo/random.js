// Small deterministic random helpers for the demo data plan: the same seed always gives the
// same data, so a company gets the same names and visits on every run.

// Park-Miller generator, returns numbers in [0, 1).
const MODULUS = 2147483647;
function seededRandom(seed) {
  let state = (Math.abs(Math.trunc(seed)) % (MODULUS - 1)) + 1;
  return () => {
    state = (state * 48271) % MODULUS;
    return (state - 1) / (MODULUS - 1);
  };
}

// Helpers bound to one generator.
function makeDice(random) {
  const int = (min, max) => min + Math.floor(random() * (max - min + 1));
  const pick = (list) => list[Math.floor(random() * list.length)];
  const chance = (probability) => random() < probability;
  // weights: numbers >= 0, same length as list.
  const weighted = (list, weights) => {
    const total = weights.reduce((sum, w) => sum + w, 0);
    let roll = random() * total;
    const index = weights.findIndex((w) => {
      roll -= w;
      return roll < 0;
    });
    return list[index === -1 ? list.length - 1 : index];
  };
  const shuffle = (list) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const digits = (count) => Array.from({ length: count }, () => int(0, 9)).join("");
  return {
    random, int, pick, chance, weighted, shuffle, digits,
  };
}

module.exports = { seededRandom, makeDice };
