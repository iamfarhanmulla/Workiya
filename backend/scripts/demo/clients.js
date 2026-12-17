const {
  FIRST_NAMES, LAST_NAMES, STREETS, CLIENT_NAMES,
} = require("./names");
const { fieldValues } = require("./fieldValues");

// Builds the demo clients of one company from its industry template: the template's client
// types (the first type is the most common), their categories (higher tiers are rarer) and
// custom fields. Each rep gets enough clients for about 110-140 planned visits a month (4-6 a
// working day, like a real field day), placed in the rep's branch city and area.

const MIN_PER_REP = 30;
const MAX_PER_REP = 110;
const MONTHLY_VISITS = [110, 140];
// Visits a month of a client without a category.
const FALLBACK_VISITS = [2, 3, 4];

function typeWeights(types) {
  return types.map((_, i) => 1 / (i + 1) ** 1.5);
}

function pickClassification(dice, template, features) {
  const types = template.clientTypes;
  if (types.length === 0) return { type: null, category: null };
  const type = dice.weighted(types, typeWeights(types));
  const categories = features.categories ? type.categories : [];
  const category = categories.length > 0
    ? dice.weighted(categories, categories.map((_, i) => i + 1))
    : null;
  return { type, category };
}

function namePatterns(industry, code) {
  return CLIENT_NAMES[`${industry}:${code}`] ?? CLIENT_NAMES[code] ?? CLIENT_NAMES.GENERIC;
}

// A client name no other demo client of the company has.
function uniqueName(dice, patterns, place, used) {
  const make = () => dice.pick(patterns)
    .replace("{f}", dice.pick(FIRST_NAMES))
    .replace("{l}", dice.pick(LAST_NAMES))
    .replace("{a}", place.area)
    .replace("{c}", place.city);
  let name = make();
  for (let tries = 0; used.has(name) && tries < 5; tries += 1) name = make();
  for (let n = 2; used.has(name); n += 1) name = `${make()} ${n}`;
  used.add(name);
  return name;
}

function placeOf(territory, rep) {
  const branch = territory[rep.branch];
  const centre = {
    latitude: branch.latitude + (rep.area - 1) * 0.02,
    longitude: branch.longitude + (rep.area % 2 === 0 ? -0.015 : 0.015),
  };
  return {
    city: branch.city, state: branch.state, area: branch.areas[rep.area], centre,
  };
}

const jitter = (dice) => (dice.random() - 0.5) * 0.016;

function newClient(dice, ctx, rep, key) {
  const { type, category } = pickClassification(dice, ctx.template, ctx.features);
  const place = placeOf(ctx.territory, rep);
  const name = uniqueName(dice, namePatterns(ctx.industry, type?.code), place, ctx.used);
  const categoryVisits = category ? category[1] : null;
  const fallback = dice.pick(FALLBACK_VISITS);
  const fields = type ? ctx.template.fields.filter((f) => f.types.includes(type.code)) : [];
  return {
    key,
    name,
    typeCode: type?.code ?? null,
    categoryName: category ? category[0] : null,
    visitsPerMonth: categoryVisits ?? fallback,
    assignmentVisits: categoryVisits === null ? fallback : null,
    repKey: rep.key,
    branch: rep.branch,
    area: rep.area,
    city: place.city,
    state: place.state,
    address: `${dice.int(1, 220)}, ${dice.pick(STREETS)} Road, ${place.area}`,
    phone: dice.chance(0.8) ? `+91 9${dice.digits(4)} ${dice.digits(5)}` : null,
    latitude: Number((place.centre.latitude + jitter(dice)).toFixed(7)),
    longitude: Number((place.centre.longitude + jitter(dice)).toFixed(7)),
    extraFields: fieldValues(dice, fields, {
      today: ctx.today, lastName: dice.pick(LAST_NAMES), area: place.area, city: place.city,
    }),
    ageDays: dice.int(60, 400),
  };
}

// ctx: { industry, template, features: { categories }, territory, today }.
function buildClients(dice, ctx, reps) {
  const state = { ...ctx, used: new Set() };
  const clients = [];
  reps.forEach((rep) => {
    const target = dice.int(...MONTHLY_VISITS);
    let visits = 0;
    let count = 0;
    while (count < MAX_PER_REP && (count < MIN_PER_REP || visits < target)) {
      const client = newClient(dice, state, rep, clients.length);
      clients.push(client);
      visits += client.visitsPerMonth;
      count += 1;
    }
  });
  return clients;
}

module.exports = {
  buildClients, typeWeights, namePatterns, MIN_PER_REP, MAX_PER_REP,
};
