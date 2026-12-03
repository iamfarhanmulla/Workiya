const {
  css, FONT, INK, MUTED, TABLE, STYLE, page,
} = require("./emailLayout");

// The "Forgot password" email, as plain text and branded HTML. The only value inserted is the
// code (six digits), so nothing needs escaping.

const DIGIT_STYLE = css(
  "width:48px;height:60px;line-height:60px;text-align:center",
  "background:#EAF0FE;border:1px dashed #A9C8FF;border-radius:10px",
  `${FONT};font-size:30px;font-weight:700;color:#1F4FD8`,
);
const WARNING_STYLE = css(
  "background:#F8F9F6;border-left:3px solid #1E9E55;border-radius:6px",
  `padding:14px 16px;font-size:13px;line-height:21px;color:${MUTED}`,
);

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
    .map((digit) => `<td style="padding:0 4px;"><div style="${DIGIT_STYLE}">${digit}</div></td>`)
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
        <td style="${WARNING_STYLE}">
          <strong style="color:${INK};">Didn't request this?</strong>
          Ignore this email. Your password won't change.
          Never share this code. WorKiya staff will never ask for it.
        </td>
      </tr></table>
    </td></tr>`;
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
  const html = page({
    title: "Reset your WorKiya password",
    preheader: `Your WorKiya password reset code is ${code}. It expires in ${minutes} minutes.`,
    tagline: "Account security",
    rows: [intro(), codeBoxes(code), expiry(minutes), warning()],
    footerLines: [
      `<strong style="color:${INK};">WorKiya</strong> &middot; Every visit, verified.`,
      "This is an automated message. Please do not reply.",
    ],
  });
  return { subject, text, html };
}

module.exports = { resetCodeEmail };
