// A reviewer reminds people whose plan is not sent (not started, draft or sent back) by email:
// at most once per person, month and day; people without an email are skipped.
const db = require("../config/db");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const extras = require("../repositories/tourProgramExtras.repository");
const terminologyRepository = require("../repositories/terminology.repository");
const companyRepository = require("../repositories/company.repository");
const mail = require("./mail.service");
const logger = require("../utils/logger");
const { requireCompanyId } = require("./companyContext");
const { tourContext } = require("./tourContext");
const { peopleInScope } = require("./tourAccess");
const { checkMonth } = require("./tourDayInput");
const { logTour, addEvent } = require("./tourAudit");
const { tourRemindEmail } = require("./tourRemindEmail");
const { toTerminologyDto } = require("./settingsDto");
const { firstOf, deadlineOf } = require("./tourCalendar");
const { userNameSql } = require("../repositories/activity.repository");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { TOUR_STATUSES: S, TOUR_EVENTS } = require("../constants/tourRules");

const REMINDABLE = [S.NOT_STARTED, S.DRAFT, S.SENT_BACK];

async function senderName(userId) {
  const { rows } = await db.query(
    `SELECT ${userNameSql("u")} AS name FROM users u WHERE u.id = @userId`,
    { userId },
  );
  return (rows[0] && rows[0].name) || "Your manager";
}

async function emailBasics(ctx, user, month) {
  const [company, terms, reminderName] = await Promise.all([
    companyRepository.findById(ctx.companyId),
    terminologyRepository.listByCompany(ctx.companyId),
    senderName(user.id),
  ]);
  return {
    companyName: company ? company.Name : "",
    planLabel: toTerminologyDto(terms)["tourProgram.singular"],
    reminderName,
    month,
    deadline: deadlineOf(month, ctx.rules.sendByDay),
  };
}

// Why a person cannot be reminded, or null.
function skipReason(person, status, already) {
  if (!person) return "Not in your team.";
  if (!REMINDABLE.includes(status)) return "This plan was already sent.";
  if (already.has(person.id)) return "Already reminded today.";
  if (!person.email) return "No email address.";
  return null;
}

async function sendOne(ctx, user, person, { basics, program, planMonth }) {
  let sent = false;
  try {
    sent = await mail.send({
      to: person.email,
      ...tourRemindEmail({ ...basics, personName: person.person.name }),
    });
  } catch (err) {
    logger.error({ err }, "Plan reminder email failed");
  }
  if (!sent) return false;
  await addEvent(db, TOUR_EVENTS.REMINDED, {
    companyId: ctx.companyId,
    userId: person.id,
    planMonth,
    programId: program ? program.id : null,
    by: user.id,
  });
  return true;
}

// body: { month, userIds, companyId? } -> { sent: [ids], skipped: [{ id, reason }] }.
async function remind(context, body) {
  const { user } = context;
  const ctx = await tourContext(requireCompanyId(user, body.companyId));
  checkMonth(ctx, body.month);
  const planMonth = firstOf(body.month);
  const ids = [...new Set(body.userIds)];
  const people = new Map((await peopleInScope(user, ctx.companyId)).map((p) => [p.id, p]));
  const programs = new Map((await tourProgramRepository.findForMonth(
    ctx.companyId,
    planMonth,
    ids.filter((id) => people.has(id)),
  )).map((p) => [p.user_id, p]));
  const already = new Set(await extras.remindedToday(ctx.companyId, ids, planMonth));
  const basics = await emailBasics(ctx, user, body.month);
  const sent = [];
  const skipped = [];
  // eslint-disable-next-line no-restricted-syntax -- one email after another
  for (const id of ids) {
    const program = programs.get(id);
    const reason = skipReason(people.get(id), program ? program.status : S.NOT_STARTED, already);
    // eslint-disable-next-line no-await-in-loop -- one email after another
    if (!reason && await sendOne(ctx, user, people.get(id), { basics, program, planMonth })) {
      sent.push(id);
    } else {
      skipped.push({ id, reason: reason || "The email could not be sent." });
    }
  }
  await logTour(context, AUDIT_EVENTS.TOUR_REMINDED, {
    companyId: ctx.companyId, entityId: body.month, after: { month: body.month, sent, skipped },
  });
  return { sent, skipped };
}

module.exports = { remind, skipReason };
