const { inviteEmail } = require("./inviteEmail");

const INVITE = Object.freeze({
  inviterName: "Ravi Sharma",
  companyName: "Acme Pharma",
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

  it("escapes names typed by users so they cannot inject HTML", () => {
    // Arrange / Act
    const { html } = inviteEmail({
      ...INVITE, inviterName: '<script>alert("x")</script>', companyName: "A & B <Co>",
    });

    // Assert
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(html).toContain("Join A &amp; B &lt;Co&gt; on WorKiya");
  });
});
