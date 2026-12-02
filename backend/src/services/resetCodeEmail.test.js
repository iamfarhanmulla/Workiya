const { resetCodeEmail } = require("./resetCodeEmail");

const DIGIT_BOX = /border:1px dashed #A9C8FF[^>]*>(\d)<\/div>/g;

// The config is frozen, so load a fresh copy with a different FRONTEND_URL.
function loadWithFrontendUrl(url) {
  const saved = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = url;
  let build;
  jest.isolateModules(() => {
    // eslint-disable-next-line n/global-require
    build = require("./resetCodeEmail").resetCodeEmail;
  });
  if (saved === undefined) delete process.env.FRONTEND_URL;
  else process.env.FRONTEND_URL = saved;
  return build;
}

describe("resetCodeEmail", () => {
  it("puts the code in the subject, the text and the preview line", () => {
    // Arrange / Act
    const email = resetCodeEmail("482913", 10);

    // Assert
    expect(email.subject).toBe("482913 is your WorKiya password reset code");
    expect(email.text).toContain("Your WorKiya password reset code is 482913.");
    expect(email.text).toContain("within 10 minutes");
    expect(email.html).toContain("password reset code is 482913. It expires in 10 minutes.");
  });

  it("shows each digit in its own dashed box", () => {
    // Arrange / Act
    const { html } = resetCodeEmail("012345", 10);

    // Assert
    const digits = [...html.matchAll(DIGIT_BOX)].map((match) => match[1]);
    expect(digits).toEqual(["0", "1", "2", "3", "4", "5"]);
    expect(html).toContain("Expires in 10 minutes &middot; works once");
  });

  it("loads the logo from the website, without a double slash", () => {
    // Arrange
    const build = loadWithFrontendUrl("https://workiya.vercel.app/");

    // Act
    const { html } = build("482913", 10);

    // Assert
    expect(html).toContain('src="https://workiya.vercel.app/email/workiya-logo.png"');
    expect(html).toContain('alt="WorKiya"');
  });
});
