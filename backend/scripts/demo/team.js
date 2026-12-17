const { FIRST_NAMES, LAST_NAMES, CITIES } = require("./names");

// Builds the demo team of one company: 1-2 managers and 4-6 reps in a manager tree, with the
// industry template's designations, and two pending invites. Pure: everything comes from the
// seeded dice and the inputs.

// Share of past visits each kind of rep completes.
const COMPLETION = { strong: 0.93, average: 0.78, weak: 0.5 };
const AREAS_PER_BRANCH = 3;

function slug(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// Demo emails use the reserved .example top-level domain, so no mail can ever be delivered.
function emailDomain(companyKey, companyId) {
  return `${slug(companyKey) || `company-${companyId}`}.example`;
}

// taken: { usernames: Set, emails: Set } of lower-case values already used in the company.
// Returns the first free handle (base, base2, base3, ...) and reserves it. Usernames and
// emails are unique within a company regardless of case.
function reserveHandle(base, domain, taken, { usernameIsEmail = false } = {}) {
  const free = (handle) => {
    const email = `${handle}@${domain}`;
    const username = usernameIsEmail ? email : handle;
    return !taken.usernames.has(username) && !taken.emails.has(email);
  };
  let handle = base;
  for (let n = 2; !free(handle); n += 1) handle = `${base}${n}`;
  const email = `${handle}@${domain}`;
  const username = usernameIsEmail ? email : handle;
  taken.usernames.add(username);
  taken.emails.add(email);
  return { username, email };
}

function designationsByAccess(template) {
  const names = (access) => template.designations
    .filter(([, role]) => role === access).map(([name]) => name);
  return { managers: names("MANAGER"), reps: names("EMPLOYEE") };
}

function managerDesignation(list, index, count) {
  if (list.length === 0) return null;
  const position = list.length - count + index;
  return list[Math.max(0, position)];
}

function repProfile(index, count) {
  if (index === 0) return "strong";
  if (index === count - 1) return "weak";
  return "average";
}

// Two branch cities, each with three areas, picked per company.
function buildTerritory(dice) {
  return dice.shuffle(CITIES).slice(0, 2).map((place) => ({
    ...place,
    areas: place.areas.slice(0, AREAS_PER_BRANCH),
  }));
}

function newPerson(dice, names, i, phone) {
  const [firstName, lastName] = [names.first[i], names.last[i]];
  return {
    firstName,
    lastName,
    phone: phone ? `+91 9${dice.digits(4)} ${dice.digits(5)}` : null,
    handleBase: `demo.${firstName}.${lastName}`.toLowerCase().replace(/[^a-z.]/g, ""),
  };
}

function buildManagers(dice, ctx, count) {
  return Array.from({ length: count }, (_, i) => ({
    ...newPerson(dice, ctx.names, i, true),
    key: `m${i}`,
    role: "MANAGER",
    designation: managerDesignation(ctx.designations.managers, i, count),
    managerKey: i === 0 ? null : "m0",
    branch: i,
    lastLoginHours: dice.int(1, 5),
    ageDays: dice.int(300, 420),
  }));
}

function buildReps(dice, ctx, managers, count) {
  const perBranch = [0, 0];
  return Array.from({ length: count }, (_, i) => {
    const branch = managers.length === 2 ? Number(i >= Math.ceil(count / 2)) : i % 2;
    const area = perBranch[branch] % AREAS_PER_BRANCH;
    perBranch[branch] += 1;
    const profile = repProfile(i, count);
    const { reps } = ctx.designations;
    return {
      ...newPerson(dice, ctx.names, managers.length + i, true),
      key: `r${i}`,
      role: "EMPLOYEE",
      designation: reps.length > 0 ? reps[i % reps.length] : null,
      managerKey: managers[managers.length === 2 ? branch : 0].key,
      branch,
      area,
      profile,
      completion: COMPLETION[profile],
      lastLoginHours: profile === "weak" ? dice.int(72, 100) : dice.int(1, 30),
      ageDays: dice.int(120, 330),
    };
  });
}

// One invite still has a working link, the other one's link has expired.
function buildInvites(dice, ctx, managers, offset) {
  const lead = managers[managers.length - 1];
  return [[20, 148], [216, -48]].map(([invitedHours, linkHours], i) => ({
    ...newPerson(dice, ctx.names, offset + i, false),
    key: `i${i}`,
    role: "EMPLOYEE",
    designation: ctx.designations.reps[0] ?? null,
    managerKey: lead.key,
    invitedHours,
    linkHours,
  }));
}

function withHandles(people, domain, taken, options) {
  return people.map(({ handleBase, ...person }) => ({
    ...person,
    ...reserveHandle(handleBase, domain, taken, options),
  }));
}

// taken: { usernames, emails } (lower case) of the company's other people; it is updated.
function buildTeam(dice, {
  companyId, companyKey, template, taken,
}) {
  const ctx = {
    names: { first: dice.shuffle(FIRST_NAMES), last: dice.shuffle(LAST_NAMES) },
    designations: designationsByAccess(template),
  };
  const domain = emailDomain(companyKey, companyId);
  const managers = buildManagers(dice, ctx, dice.int(1, 2));
  const reps = buildReps(dice, ctx, managers, dice.int(4, 6));
  const invites = buildInvites(dice, ctx, managers, managers.length + reps.length);
  return {
    managers: withHandles(managers, domain, taken),
    reps: withHandles(reps, domain, taken),
    invites: withHandles(invites, domain, taken, { usernameIsEmail: true }),
    territory: buildTerritory(dice),
  };
}

module.exports = {
  buildTeam, reserveHandle, emailDomain, slug, COMPLETION, AREAS_PER_BRANCH,
};
