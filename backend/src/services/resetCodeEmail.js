const config = require("../config/env");

// The "Forgot password" email, as plain text and branded HTML. HTML email needs tables and
// inline styles: Gmail and Outlook drop <style> blocks, flexbox and SVG. The only value inserted
// is the code (six digits) and the logo URL from our own config, so nothing needs escaping.

const css = (...parts) => parts.join(";");
const FONT = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = "#10172E";
const MUTED = "#5C6373";
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0"';

const STYLE = Object.freeze({
  body: "margin:0;padding:0;background:#EEF0F4",
  card: css(
    "max-width:560px;background:#FFFFFF;border-radius:16px;overflow:hidden",
    "box-shadow:0 12px 32px -18px rgba(16,23,46,.35)",
  ),
  header: `background:${INK};padding:28px 24px 22px`,
  tagline: css(
    `margin:6px 0 0;${FONT};font-size:11px;line-height:16px`,
    "letter-spacing:2px;text-transform:uppercase;color:#8DE5AC",
  ),
  title: "margin:0 0 10px;font-size:24px;line-height:32px;font-weight:700",
  lead: `margin:0 0 28px;font-size:15px;line-height:24px;color:${MUTED}`,
  digit: css(
    "width:48px;height:60px;line-height:60px;text-align:center",
    "background:#EAF0FE;border:1px dashed #A9C8FF;border-radius:10px",
    `${FONT};font-size:30px;font-weight:700;color:#1F4FD8`,
  ),
  expiry: css(
    "display:inline-block;padding:6px 14px;border-radius:20px",
    "background:#FDF3E1;color:#B7791F;font-size:13px;line-height:18px;font-weight:600",
  ),
  warning: css(
    "background:#F8F9F6;border-left:3px solid #1E9E55;border-radius:6px",
    `padding:14px 16px;font-size:13px;line-height:21px;color:${MUTED}`,
  ),
  footer: css(
    "background:#F4F5F1;border-top:1px solid #E2E4DD;padding:20px 24px",
    `${FONT};font-size:12px;line-height:19px;color:#8A90A0`,
  ),
  preheader: "display:none;max-height:0;overflow:hidden",
});

// The logo is a PNG on the website because email apps don't show SVG.
function logoUrl() {
  return `${config.frontendUrl.replace(/\/+$/, "")}/email/workiya-logo.png`;
}

function header() {
  const logo = `<img src="${logoUrl()}" width="142" height="63" alt="WorKiya"`
    + ' style="display:block;border:0;">';
  return `<tr><td align="center" style="${STYLE.header}">
      ${logo}
      <p style="${STYLE.tagline}">Account security</p>
    </td></tr>`;
}

function intro() {
  return `<tr><td align="center" style="padding:40px 44px 0;${FONT};color:${INK};">
      <h1 style="${STYLE.title}">Your password reset code</h1>
      <p style="${STYLE.lead}">
        Enter this code on the WorKiya reset page to choose a new password.
      </p>
    </td></tr>`;
}

// One box per digit.
function codeBoxes(code) {
  const cells = [...code]
    .map((digit) => `<td style="padding:0 4px;"><div style="${STYLE.digit}">${digit}</div></td>`)
    .join("\n        ");
  return `<tr><td align="center" style="padding:0 24px;">
      <table ${TABLE}><tr>
        ${cells}
      </tr></table>
    </td></tr>`;
}

function expiry(minutes) {
  return `<tr><td align="center" style="padding:18px 44px 32px;${FONT};">
      <span style="${STYLE.expiry}">Expires in ${minutes} minutes &middot; works once</span>
    </td></tr>`;
}

function warning() {
  return `<tr><td style="padding:0 44px 36px;${FONT};">
      <table ${TABLE} width="100%"><tr>
        <td style="${STYLE.warning}">
          <strong style="color:${INK};">Didn't request this?</strong>
          Ignore this email. Your password won't change.
          Never share this code. WorKiya staff will never ask for it.
        </td>
      </tr></table>
    </td></tr>`;
}

function footer() {
  return `<tr><td align="center" style="${STYLE.footer}">
      <strong style="color:${INK};">WorKiya</strong> &middot; Every visit, verified.<br>
      This is an automated message. Please do not reply.
    </td></tr>`;
}

function html(code, minutes) {
  const viewport = '<meta name="viewport" content="width=device-width,initial-scale=1">';
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8">${viewport}<title>Reset your WorKiya password</title></head>
<body style="${STYLE.body};">
<div style="${STYLE.preheader};">
  Your WorKiya password reset code is ${code}. It expires in ${minutes} minutes.
</div>
<table ${TABLE} width="100%" style="background:#EEF0F4;">
<tr><td align="center" style="padding:40px 16px;">
  <table ${TABLE} width="100%" style="${STYLE.card};">
    ${header()}
    ${intro()}
    ${codeBoxes(code)}
    ${expiry(minutes)}
    ${warning()}
    ${footer()}
  </table>
</td></tr>
</table>
</body>
</html>
`;
}

function resetCodeEmail(code, minutes) {
  const subject = `${code} is your WorKiya password reset code`;
  const text = [
    `Your WorKiya password reset code is ${code}.`,
    "",
    `Enter it on the reset page within ${minutes} minutes. It works once.`,
    "",
    "If you did not ask to reset your password, ignore this email: your password stays the same.",
    "Never share this code. WorKiya staff will never ask for it.",
  ].join("\n");
  return { subject, text, html: html(code, minutes) };
}

module.exports = { resetCodeEmail };
