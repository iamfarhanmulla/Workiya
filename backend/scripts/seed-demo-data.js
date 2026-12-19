const path = require("node:path");
const crypto = require("node:crypto");
const { INDUSTRIES, INDUSTRY_TEMPLATES } = require("../src/constants/industryTemplates");
const { loadCompany, loadTaken, loadLookups } = require("./demo/load");
const { buildDemoPlan, summarize, describePlan } = require("./demo/plan");
const { removeDemoData } = require("./demo/remove");
const { insertPeople, insertInviteLinks, inSequence } = require("./demo/insertPeople");
const { placeTerritory } = require("./demo/insertTerritory");
const { ensureVisitType, insertClients, insertAssignments } = require("./demo/insertWork");
const { insertVisits } = require("./demo/insertVisits");
const { insertWorkDays } = require("./demo/insertWorkDays");
const { insertTourPrograms } = require("./demo/insertTourPrograms");
const { insertClientChanges } = require("./demo/insertClientChanges");
const { insertClientLocations } = require("./demo/insertClientLocations");

// Fills companies with demo data that fits each company's industry, so every dashboard has
// something to show: a team in a manager tree, clients of the template's types and
// categories, 8 weeks of visits, today's visits, reports, daily reports (work days), monthly
// plans (tour programs), client change requests and pending invites. Everything is tagged
// DEMO_DATA; a run first removes the company's earlier demo data, and --remove only deletes
// it. Writes need --yes; each company is written in one transaction. Demo people get a
// random password, or DEMO_USER_PASSWORD when set (for signing in on a TEST database).
const DEFAULT_URL_ENV = "DATABASE_URL_DIRECT";
const USER_AGENT = "scripts/seed-demo-data";
const USAGE = "Usage: node scripts/seed-demo-data.js --companies 1,2 [--yes] [--remove]\n"
  + "         [--industry 1=PHARMA,2=FIELD_SERVICE] [--url-env <ENV_NAME>]\n"
  + `Industries: ${INDUSTRIES.join(", ")}\n`;

function parseArgs(argv) {
  const args = argv.slice(2);
  const valueOf = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const list = (text) => (text ? text.split(",").map((s) => s.trim()).filter(Boolean) : []);
  const pairs = list(valueOf("--industry")).map((pair) => {
    const [id, code = ""] = pair.split("=");
    return [Number(id), code.trim().toUpperCase()];
  });
  return {
    confirmed: args.includes("--yes"),
    remove: args.includes("--remove"),
    urlEnv: valueOf("--url-env") ?? DEFAULT_URL_ENV,
    companyIds: [...new Set(list(valueOf("--companies")).map(Number))],
    industries: new Map(pairs),
  };
}

// The first thing wrong with the options, or null.
function problemWith(options) {
  if (!options.urlEnv || options.urlEnv.startsWith("--")) return "--url-env needs a name.";
  if (options.companyIds.length === 0
    || options.companyIds.some((id) => !Number.isInteger(id) || id <= 0)) {
    return "--companies needs company ids, e.g. --companies 1,2,4.";
  }
  if (options.remove && options.industries.size > 0) return "--industry cannot go with --remove.";
  const wrong = [...options.industries].find(([id, code]) => !options.companyIds.includes(id)
    || !INDUSTRIES.includes(code));
  return wrong ? `--industry ${wrong[0]}=${wrong[1]}: not a listed company or industry.` : null;
}

async function makeHashes(passwords, demoPassword) {
  const random = () => crypto.randomBytes(32).toString("hex");
  return {
    login: await passwords.hashPassword(demoPassword || random()),
    locked: await passwords.hashPassword(random()),
  };
}

async function writeAudit(tx, companyId, eventType, newValue) {
  await tx.query(`
    INSERT INTO audit_logs
      (event_type, entity_type, entity_id, company_id, new_value, user_agent)
    VALUES (@eventType, 'Company', @entityId, @companyId, @newValue::jsonb, @userAgent)`, {
    eventType,
    entityId: String(companyId),
    companyId,
    newValue: JSON.stringify(newValue),
    userAgent: USER_AGENT,
  });
}

// Removes the old demo data, then writes the plan; one transaction.
async function writeCompany(tx, { company, plan, hashes }) {
  const removed = await removeDemoData(tx, company.id);
  const lookups = await loadLookups(tx, company.id);
  const userIds = await insertPeople(tx, company.id, plan, { lookups, hashes });
  await insertInviteLinks(tx, company.id, plan, userIds);
  const place = await placeTerritory(tx, { company, lookups }, plan, userIds);
  const typeId = await ensureVisitType(tx, company.id, plan.industry, lookups);
  const ctx = {
    company, lookups, userIds, typeId,
  };
  const clientIds = await insertClients(tx, ctx, plan, place);
  await insertAssignments(tx, ctx, plan, clientIds);
  const work = await insertVisits(tx, ctx, plan, clientIds);
  const workDays = await insertWorkDays(tx, ctx, plan, place);
  const tourPrograms = await insertTourPrograms(tx, { ...ctx, clientIds }, plan, place);
  const clientChanges = await insertClientChanges(tx, { ...ctx, clientIds }, plan, place);
  const clientLocations = await insertClientLocations(tx, { ...ctx, clientIds }, plan);
  const written = {
    removed,
    people: userIds.size,
    clients: clientIds.length,
    areas: place.createdAreas,
    ...work,
    workDays,
    tourPrograms,
    clientChanges,
    clientLocations,
  };
  await writeAudit(tx, company.id, "DEMO_DATA_SEEDED", written);
  return written;
}

async function removeOnly(db, company, { confirmed, out }, label) {
  if (!confirmed) {
    return out(`${label}: would remove ${company.demo_users} demo people and `
      + `${company.demo_clients} demo clients with their visits and reports.\n`);
  }
  const removed = await db.withTransaction(async (tx) => {
    const counts = await removeDemoData(tx, company.id);
    await writeAudit(tx, company.id, "DEMO_DATA_REMOVED", counts);
    return counts;
  });
  return out(`${label}: removed ${removed.users} people, ${removed.clients} clients, `
    + `${removed.visits} visits, ${removed.reports} reports, ${removed.workDays} daily reports, `
    + `${removed.tourPrograms} monthly plans, ${removed.clientChanges} client changes.\n`);
}

// Sets the industry with the product's own setup service (its own transaction and audit
// entry), only when it changes. Returns the company row to seed with.
async function applyIndustry(db, company, industry, { confirmed, setup }) {
  if (!industry || industry === company.industry || !confirmed) return company;
  await setup.applyIndustry({
    companyId: company.id, userId: null, ip: null, userAgent: USER_AGENT,
  }, { industry });
  return loadCompany(db, company.id);
}

function planFor(company, industry, taken, predicted) {
  const features = predicted
    ? INDUSTRY_TEMPLATES[industry].features : { categories: company.feature_categories };
  return buildDemoPlan({
    companyId: company.id,
    companyKey: company.key,
    industry,
    features,
    today: company.today,
    nowMinutes: company.now_minutes,
    taken,
  });
}

function signInNote(company, plan) {
  const names = (people) => people.map((p) => p.username).join(", ");
  return `    company code: ${company.key}\n`
    + `    sign in as managers: ${names(plan.managers)}\n`
    + `    sign in as reps: ${names(plan.reps)}\n`;
}

async function seedOne(db, found, options) {
  const label = `Company ${found.id} (${found.name})`;
  const industry = options.industries.get(found.id) ?? found.industry ?? "GENERAL";
  const change = industry !== (found.industry ?? "GENERAL");
  const company = await applyIndustry(db, found, industry, options);
  const taken = await loadTaken(db, found.id);
  const plan = planFor(company, industry, taken, change && !options.confirmed);
  const counts = describePlan(summarize(plan, company.today));
  const intro = change ? `industry ${found.industry ?? "none"} -> ${industry}`
    : `industry ${industry}`;
  if (!options.confirmed) {
    return options.out(`${label}, ${intro}: would replace ${found.demo_users} demo people and `
      + `${found.demo_clients} demo clients with\n    ${counts}\n`);
  }
  const written = await db.withTransaction((tx) => writeCompany(tx, {
    company, plan, hashes: options.hashes,
  }));
  return options.out(`${label}, ${intro}: removed ${written.removed.users} old demo people and `
    + `${written.removed.clients} old demo clients, created ${written.areas} areas, added\n`
    + `    ${counts}\n${signInNote(company, plan)}`);
}

async function runCompany(db, companyId, options) {
  const company = await loadCompany(db, companyId);
  if (!company) return options.out(`Company ${companyId}: not found, skipped.\n`);
  try {
    if (options.remove) return await removeOnly(db, company, options, `Company ${companyId}`);
    return await seedOne(db, company, options);
  } catch (err) {
    err.message = `company ${companyId}: ${err.message}`;
    throw err;
  }
}

// Returns the process exit code. deps: { env, out, db (src/config/db or a fake), setup
// (companySetup.service), passwords (password.service) }.
async function main(argv, deps) {
  const { env, out, db } = deps;
  const options = parseArgs(argv);
  const problem = problemWith(options);
  const demoPassword = env.DEMO_USER_PASSWORD || "";
  if (problem) {
    out(`${problem}\n${USAGE}`);
    return 1;
  }
  if (demoPassword && !deps.passwords.isAcceptablePassword(demoPassword)) {
    out("DEMO_USER_PASSWORD must be 8 to 256 characters.\n");
    return 1;
  }
  const url = env[options.urlEnv];
  if (!url) throw new Error(`${options.urlEnv} is not set.`);
  out(`Target: ${options.urlEnv}\n`);
  if (!options.remove) {
    out(demoPassword ? "Demo people sign in with the password in DEMO_USER_PASSWORD.\n"
      : "Demo people get a random password (nobody can sign in as them).\n");
  }
  await db.configure({ url });
  try {
    const hashes = options.confirmed && !options.remove
      ? await makeHashes(deps.passwords, demoPassword) : null;
    const run = {
      ...options, out, setup: deps.setup, hashes,
    };
    await inSequence(options.companyIds, (companyId) => runCompany(db, companyId, run));
    if (!options.confirmed) out("Dry run only. Re-run with --yes to write.\n");
    return 0;
  } finally {
    await db.closePool();
  }
}

/* eslint-disable n/global-require -- CLI only: load backend/.env before the app modules */
function runCli(argv = process.argv) {
  require("dotenv").config({ path: path.resolve(__dirname, "..", ".env"), quiet: true });
  return main(argv, {
    env: process.env,
    out: (text) => process.stdout.write(text),
    db: require("../src/config/db"),
    setup: require("../src/services/companySetup.service"),
    passwords: require("../src/services/password.service"),
  }).then((code) => {
    process.exitCode = code;
  }).catch((err) => {
    process.stderr.write(`Demo data failed: ${err.message}\n`);
    process.exitCode = 1;
  });
}
/* eslint-enable n/global-require */

if (require.main === module) runCli();

module.exports = {
  parseArgs, problemWith, main, runCli, writeCompany,
};
