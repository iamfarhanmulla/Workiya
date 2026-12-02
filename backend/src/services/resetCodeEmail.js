// The "Forgot password" email, as plain text and simple HTML. The only value inserted is the
// code, which is six digits, so nothing needs escaping.
function resetCodeEmail(code, minutes) {
  const subject = `${code} is your Workiya password reset code`;
  const text = [
    `Your Workiya password reset code is ${code}.`,
    "",
    `Enter it on the reset page within ${minutes} minutes. It works once.`,
    "",
    "If you did not ask to reset your password, ignore this email: your password stays the same.",
    "Never share this code. Workiya staff will never ask for it.",
  ].join("\n");
  const font = "font-family:Arial,Helvetica,sans-serif;color:#1f2933";
  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f5f6f8;${font}">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:8px;padding:28px">
    <h1 style="margin:0 0 16px;font-size:20px">Reset your Workiya password</h1>
    <p style="margin:0 0 16px;font-size:15px">Your code is:</p>
    <p style="margin:0 0 16px;font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
    <p style="margin:0 0 16px;font-size:15px">
      Enter it on the reset page within ${minutes} minutes. It works once.
    </p>
    <p style="margin:0;font-size:13px;color:#52606d">
      If you did not ask to reset your password, ignore this email: your password stays the same.
      Never share this code. Workiya staff will never ask for it.
    </p>
  </div>
</body>
</html>
`;
  return { subject, text, html };
}

module.exports = { resetCodeEmail };
