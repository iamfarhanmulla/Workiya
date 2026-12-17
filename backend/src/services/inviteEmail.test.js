const { inviteEmail } = require("./inviteEmail");

const INVITE = Object.freeze({
  inviterName: "Ravi Sharma",
  companyName: "Acme Pharma",
  companyCode: "acme-pharma",
  username: "asha@acme.test",
  roleName: "Employee",
  link: "https://workiya.vercel.app/accept-invite#token=abc",
  days: 7,
});

describe("inviteEmail", () => {
  it("names the inviter and company and links the Accept button", () => {
    // Arrange / Act
    const email = inviteEmail(INVITE);

    // Assert
    expect(email.subject).toBe("Ravi Sharma invited you to Acme Pharma on WorKiya");
    expect(email.text).toContain(INVITE.link);
    expect(email.text).toContain("expires in 7 days");
    expect(email.html).toContain(`href="${INVITE.link}"`);
    expect(email.html).toContain("Join Acme Pharma on WorKiya");
    expect(email.html).toContain("Link expires in 7 days");
  });

  it("tells the person the company code and username they sign in with", () => {
    // Arrange / Act
    const email = inviteEmail(INVITE);

    // Assert
    expect(email.text).toContain("Company code: acme-pharma");
    expect(email.text).toContain("Username: asha@acme.test");
    expect(email.html).toContain("Company code: <strong");
    expect(email.html).toContain(">acme-pharma</strong>");
    expect(email.html).toContain(">asha@acme.test</strong>");
  });

  it("leaves the username out when the invite did not set one", () => {
    // Arrange / Act
    const email = inviteEmail({ ...INVITE, username: null });

    // Assert
    expect(email.text).toContain("Company code: acme-pharma");
    expect(email.text).not.toContain("Username:");
    expect(email.html).not.toContain("Username:");
  });

  it("escapes names typed by users so they cannot inject HTML", () => {
    // Arrange / Act
    const { html } = inviteEmail({
      ...INVITE,
      inviterName: '<script>alert("x")</script>',
      companyName: "A & B <Co>",
      companyCode: "<b>code</b>",
    });

    // Assert
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(html).toContain("Join A &amp; B &lt;Co&gt; on WorKiya");
    expect(html).toContain("&lt;b&gt;code&lt;/b&gt;");
  });
});
