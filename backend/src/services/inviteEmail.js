const {
  css, FONT, INK, MUTED, STYLE, escapeHtml, page,
} = require("./emailLayout");

// The invite email: who invited whom, to which company, the company code (and username) they
// will sign in with, and an "Accept invite" button. Names and codes come from users, so they
// are escaped; the link is built by us.

const BUTTON_STYLE = css(
  "display:inline-block;background:#3646C4;color:#FFFFFF;text-decoration:none",
  `${FONT};font-weight:600;font-size:15px;line-height:20px;padding:13px 28px;border-radius:10px`,
);
const FALLBACK_STYLE = `${FONT};font-size:12.5px;line-height:20px;color:${MUTED}`;

function intro(invite) {
  const who = escapeHtml(invite.inviterName);
  const company = escapeHtml(invite.companyName);
  const role = escapeHtml(invite.roleName);
  return `<tr><td align="center" style="padding:36px 44px 0;${FONT};color:${INK};">
      <h1 style="${STYLE.title}">Join ${company} on WorKiya</h1>
      <p style="${STYLE.lead}">
        <strong style="color:${INK};">${who}</strong> invited you to join the team as
        <strong style="color:${INK};">${role}</strong>. Set your password to get started.
      </p>
      <a href="${invite.link}" style="${BUTTON_STYLE}">Accept invite</a>
    </td></tr>`;
}

const CODE_STYLE = css(
  `${FONT};font-size:14px;line-height:22px;color:${MUTED}`,
  "padding:0 44px 6px",
);

// "Sign in with": the company code, and the username when the invite set one.
function signInWith(invite) {
  const user = invite.username
    ? `<br>Username: <strong style="color:${INK};">${escapeHtml(invite.username)}</strong>`
    : "";
  return `<tr><td align="center" style="${CODE_STYLE}">
      Company code: <strong style="color:${INK};">${escapeHtml(invite.companyCode)}</strong>${user}
    </td></tr>`;
}

function signInText(invite) {
  return [
    "To sign in later, use:",
    `  Company code: ${invite.companyCode}`,
    ...(invite.username ? [`  Username: ${invite.username}`] : []),
  ];
}

function expiry(days) {
  return `<tr><td align="center" style="padding:18px 44px 26px;${FONT};">
      <span style="${STYLE.expiry}">Link expires in ${days} days &middot; works once</span>
    </td></tr>`;
}

function fallback(link) {
  return `<tr><td align="center" style="padding:0 44px 30px;${FALLBACK_STYLE}">
      Button not working? Copy this link into your browser:<br>
      <a href="${link}" style="color:#3646C4;word-break:break-all;">${link}</a>
    </td></tr>`;
}

// invite: { inviterName, companyName, companyCode, username?, roleName, link, days }.
function inviteEmail(invite) {
  const subject = `${invite.inviterName} invited you to ${invite.companyName} on WorKiya`;
  const text = [
    `${invite.inviterName} invited you to join ${invite.companyName} on WorKiya as `
      + `${invite.roleName}.`,
    "",
    "Open this link to set your password:",
    invite.link,
    "",
    `The link works once and expires in ${invite.days} days.`,
    "",
    ...signInText(invite),
    "",
    "Not expecting this? Ignore this email and no account is created.",
  ].join("\n");
  const html = page({
    title: "You're invited to WorKiya",
    preheader: `${escapeHtml(invite.inviterName)} invited you to `
      + `${escapeHtml(invite.companyName)}. Set your password to get started.`,
    tagline: "You're invited",
    rows: [intro(invite), expiry(invite.days), signInWith(invite), fallback(invite.link)],
    footerLines: [
      "Not expecting this? Ignore it and no account is created.",
      `<strong style="color:${INK};">WorKiya</strong> &middot; Every visit, verified.`,
    ],
  });
  return { subject, text, html };
}

module.exports = { inviteEmail };
