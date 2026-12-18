/* eslint-disable @stylistic/max-len -- readable one-line fixtures */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/tourProgram.repository");
jest.mock("../repositories/tourProgramExtras.repository");
jest.mock("../repositories/terminology.repository");
jest.mock("../repositories/company.repository");
jest.mock("./mail.service");
jest.mock("./tourContext");
jest.mock("./tourAccess");
jest.mock("./tourAudit");

const db = require("../config/db");
const { rows } = require("../../test/helpers/mockDb");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const extras = require("../repositories/tourProgramExtras.repository");
const terminologyRepository = require("../repositories/terminology.repository");
const companyRepository = require("../repositories/company.repository");
const mail = require("./mail.service");
const { tourContext } = require("./tourContext");
const { peopleInScope } = require("./tourAccess");
const tourAudit = require("./tourAudit");
const { remind, skipReason } = require("./tourRemind.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.manager, ip: "1.1.1.1", userAgent: "ua" };
const person = (id, email = `${id}@x.test`) => ({ id, email, person: { id, name: `P${id}` } });

beforeEach(() => {
  db.reset([rows({ name: "Max Manager" })]);
  tourContext.mockResolvedValue({ companyId: 2, today: "2026-12-18", rules: { sendByDay: 25 } });
  peopleInScope.mockResolvedValue([person(31), person(32), person(33, null), person(34), person(35), person(36)]);
  tourProgramRepository.findForMonth.mockResolvedValue([
    { id: 7, user_id: 32, status: "SUBMITTED" }, { id: 8, user_id: 35, status: "DRAFT" },
  ]);
  extras.remindedToday.mockResolvedValue([34]);
  terminologyRepository.listByCompany.mockResolvedValue([{ term_key: "tourProgram.singular", label: "Tour program" }]);
  companyRepository.findById.mockResolvedValue({ Name: "Globex" });
  mail.send.mockResolvedValue(true);
});

describe("tourRemind.remind", () => {
  it("emails people whose plan is not sent, once a day, and explains every skip", async () => {
    // Arrange
    mail.send.mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockRejectedValueOnce(new Error("smtp"));

    // Act
    const result = await remind(CONTEXT, { month: "2027-01", userIds: [31, 32, 33, 34, 35, 99, 36] });

    // Assert
    expect(result).toEqual({
      sent: [31, 35],
      skipped: [
        { id: 32, reason: "This plan was already sent." },
        { id: 33, reason: "No email address." },
        { id: 34, reason: "Already reminded today." },
        { id: 99, reason: "Not in your team." },
        { id: 36, reason: "The email could not be sent." },
      ],
    });
    expect(mail.send.mock.calls[0][0]).toMatchObject({ to: "31@x.test", subject: "Please send your tour program for January 2027" });
    expect(tourAudit.addEvent).toHaveBeenCalledTimes(2);
    expect(tourAudit.addEvent).toHaveBeenCalledWith(db, "REMINDED", expect.objectContaining({ userId: 35, programId: 8, by: 20 }));
    expect(tourAudit.addEvent).toHaveBeenCalledWith(db, "REMINDED", expect.objectContaining({ userId: 31, programId: null }));
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_REMINDED", expect.objectContaining({ entityId: "2027-01" }));
  });

  it("falls back to generic names and skips when mail is not set up", async () => {
    // Arrange
    db.reset([rows()]);
    companyRepository.findById.mockResolvedValue(null);
    mail.send.mockResolvedValue(false);

    // Act
    const result = await remind(CONTEXT, { month: "2027-01", userIds: [31] });

    // Assert
    expect(result.skipped).toEqual([{ id: 31, reason: "The email could not be sent." }]);
    expect(mail.send.mock.calls[0][0].text).toContain("Your manager reminds you");
  });

  it("knows why a person cannot be reminded", () => {
    // Act / Assert
    expect(skipReason(person(1), "NOT_STARTED", new Set())).toBeNull();
    expect(skipReason(undefined, "DRAFT", new Set())).toBe("Not in your team.");
  });
});
