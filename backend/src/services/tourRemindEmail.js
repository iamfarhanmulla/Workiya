const {
  css, FONT, INK, STYLE, escapeHtml, siteUrl, page,
} = require("./emailLayout");

// The reminder to send a monthly plan: who reminds whom, which month, the deadline and an
// "Open my plan" button. Names come from users, so they are escaped; the link is built by us.

const BUTTON_STYLE = css(
  "display:inline-block;background:#3646C4;color:#FFFFFF;text-decoration:none",
  `${FONT};font-weight:600;font-size:15px;line-height:20px;padding:13px 28px;border-radius:10px`,
);

function monthLabel(month) {
  const [year, mon] = month.split("-").map(Number);
  return new Date(Date.UTC(year, mon - 1, 1))
    .toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

function dateLabel(date) {
  return new Date(`${date}T00:00:00Z`)
    .toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

// reminder: { personName, reminderName, companyName, planLabel, month, deadline }.
function tourRemindEmail(reminder) {
  const month = monthLabel(reminder.month);
  const deadline = dateLabel(reminder.deadline);
  const link = siteUrl("/dashboard/tour-program");
  const label = reminder.planLabel;
  const subject = `Please send your ${label.toLowerCase()} for ${month}`;
  const text = [
    `Hi ${reminder.personName},`,
    "",
    `${reminder.reminderName} reminds you to send your ${label.toLowerCase()} for ${month}`
      + ` (due ${deadline}).`,
    "",
    "Open it here:",
    link,
  ].join("\n");
  const body = `<tr><td align="center" style="padding:36px 44px 32px;${FONT};color:${INK};">
      <h1 style="${STYLE.title}">${escapeHtml(label)} for ${escapeHtml(month)}</h1>
      <p style="${STYLE.lead}">
        Hi ${escapeHtml(reminder.personName)}, <strong style="color:${INK};">`
    + `${escapeHtml(reminder.reminderName)}</strong> reminds you to send your
        ${escapeHtml(label.toLowerCase())} (due ${escapeHtml(deadline)}).
      </p>
      <a href="${link}" style="${BUTTON_STYLE}">Open my plan</a>
    </td></tr>`;
  const html = page({
    title: subject,
    preheader: `${escapeHtml(label)} for ${escapeHtml(month)} is due ${escapeHtml(deadline)}.`,
    tagline: escapeHtml(reminder.companyName),
    rows: [body],
    footerLines: [`<strong style="color:${INK};">WorKiya</strong> &middot; Every visit, verified.`],
  });
  return { subject, text, html };
}

module.exports = { tourRemindEmail, monthLabel };
