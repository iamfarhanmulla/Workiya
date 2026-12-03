const config = require("../config/env");

// Shared frame of WorKiya's HTML emails: dark header with the logo, white card, grey footer.
// HTML email needs tables and inline styles: Gmail and Outlook drop <style> blocks, flexbox
// and SVG.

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
  expiry: css(
    "display:inline-block;padding:6px 14px;border-radius:20px",
    "background:#FDF3E1;color:#B7791F;font-size:13px;line-height:18px;font-weight:600",
  ),
  footer: css(
    "background:#F4F5F1;border-top:1px solid #E2E4DD;padding:20px 24px",
    `${FONT};font-size:12px;line-height:19px;color:#8A90A0`,
  ),
  preheader: "display:none;max-height:0;overflow:hidden",
});

const HTML_ESCAPES = Object.freeze({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
});

// For any text that comes from users (names, company names) before it goes into the HTML.
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

function siteUrl(path) {
  return `${config.frontendUrl.replace(/\/+$/, "")}${path}`;
}

// The logo is a PNG on the website because email apps don't show SVG.
function header(tagline) {
  const logo = `<img src="${siteUrl("/email/workiya-logo.png")}" width="142" height="63"`
    + ' alt="WorKiya" style="display:block;border:0;">';
  return `<tr><td align="center" style="${STYLE.header}">
      ${logo}
      <p style="${STYLE.tagline}">${tagline}</p>
    </td></tr>`;
}

// lines: trusted HTML (callers escape any user text).
function footer(lines) {
  return `<tr><td align="center" style="${STYLE.footer}">
      ${lines.join("<br>\n      ")}
    </td></tr>`;
}

// rows: the card's <tr> rows between the header and the footer.
function page({
  title, preheader, tagline, rows, footerLines,
}) {
  const viewport = '<meta name="viewport" content="width=device-width,initial-scale=1">';
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8">${viewport}<title>${title}</title></head>
<body style="${STYLE.body};">
<div style="${STYLE.preheader};">
  ${preheader}
</div>
<table ${TABLE} width="100%" style="background:#EEF0F4;">
<tr><td align="center" style="padding:40px 16px;">
  <table ${TABLE} width="100%" style="${STYLE.card};">
    ${header(tagline)}
    ${rows.join("\n    ")}
    ${footer(footerLines)}
  </table>
</td></tr>
</table>
</body>
</html>
`;
}

module.exports = {
  css, FONT, INK, MUTED, TABLE, STYLE, escapeHtml, siteUrl, page,
};
