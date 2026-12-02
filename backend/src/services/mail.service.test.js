jest.mock("nodemailer", () => ({ createTransport: jest.fn() }));

const SETTINGS = {
  host: "smtp.gmail.com",
  port: 465,
  user: "sender@gmail.test",
  password: "app-pass",
  from: "W <x@y>",
};

function loadWith({ mail, nodeEnv = "production" }) {
  jest.resetModules();
  jest.doMock("../config/env", () => ({ nodeEnv, mail }));
  jest.doMock("../utils/logger", () => ({ info: jest.fn(), error: jest.fn() }));
  /* eslint-disable n/global-require -- reload with the mocked config above */
  return {
    service: require("./mail.service"),
    nodemailer: require("nodemailer"),
    logger: require("../utils/logger"),
  };
  /* eslint-enable n/global-require */
}

const MESSAGE = {
  to: "eve@globex.test", subject: "S", text: "T", html: "<p>T</p>", devPreview: "Code: 123456",
};

describe("mail.service", () => {
  it("sends through SMTP with TLS from the configured sender", async () => {
    // Arrange
    const sendMail = jest.fn().mockResolvedValue({});
    const { service, nodemailer } = loadWith({ mail: SETTINGS });
    nodemailer.createTransport.mockReturnValue({ sendMail });

    // Act
    const sent = await service.send(MESSAGE);

    // Assert
    expect(sent).toBe(true);
    expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "smtp.gmail.com", port: 465, secure: true, tls: { minVersion: "TLSv1.2" },
    }));
    expect(sendMail).toHaveBeenCalledWith({
      from: "W <x@y>", to: "eve@globex.test", subject: "S", text: "T", html: "<p>T</p>",
    });
  });

  it("requires STARTTLS on a port other than 465", () => {
    // Arrange
    const { service, nodemailer } = loadWith({ mail: SETTINGS });

    // Act
    service.createTransport({ ...SETTINGS, port: 587 });

    // Assert
    expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      secure: false, requireTLS: true,
    }));
  });

  it("shows the email in the console during development when SMTP is not set", async () => {
    // Arrange
    const mail = { ...SETTINGS, host: "" };
    const { service, logger } = loadWith({ mail, nodeEnv: "development" });

    // Act
    const sent = await service.send(MESSAGE);

    // Assert
    expect(sent).toBe(false);
    expect(logger.info.mock.calls[0][0].devPreview).toBe("Code: 123456");
  });

  it("never logs the preview in production when SMTP is not set", async () => {
    // Arrange
    const { service, logger } = loadWith({ mail: { ...SETTINGS, password: "" } });

    // Act
    const sent = await service.send(MESSAGE);

    // Assert
    expect(sent).toBe(false);
    expect(logger.info).not.toHaveBeenCalled();
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain("123456");
  });
});
