const nodemailer = require("nodemailer");
const config = require("../config/env");
const logger = require("../utils/logger");

const SMTPS_PORT = 465;
let transport = null;

function isConfigured(settings = config.mail) {
  return Boolean(settings.host && settings.user && settings.password && settings.from);
}

// Created once per instance. Port 465 is TLS from the first byte; any other port
// must upgrade with STARTTLS, so the password never travels in clear text.
function createTransport(settings = config.mail) {
  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.port === SMTPS_PORT,
    requireTLS: settings.port !== SMTPS_PORT,
    auth: { user: settings.user, pass: settings.password },
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });
}

function getTransport() {
  transport = transport || createTransport();
  return transport;
}

// Sends one email and resolves true once the mail server accepted it. Without SMTP settings
// nothing is sent: a developer sees `devPreview` in the console instead, and production logs
// an error (never the preview, which may hold a one-time code).
async function send({
  to, subject, text, html, devPreview,
}) {
  if (!isConfigured()) {
    if (config.nodeEnv === "development") {
      logger.info({ to, subject, devPreview }, "Email not sent: SMTP is not configured");
    } else {
      logger.error({ subject }, "Email not sent: SMTP is not configured");
    }
    return false;
  }
  await getTransport().sendMail({
    from: config.mail.from, to, subject, text, html,
  });
  return true;
}

module.exports = { send, isConfigured, createTransport };
