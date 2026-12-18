/* eslint-disable @stylistic/max-len -- readable one-line test names and fixtures */
jest.mock("../services/tourProgramMine.service");
jest.mock("../services/tourProgramDays.service");
jest.mock("../services/tourProgramFill.service");
jest.mock("../services/tourProgramSend.service");
jest.mock("../services/tourReview.service");
jest.mock("../services/tourComments.service");
jest.mock("../services/tourProgramList.service");
jest.mock("../services/tourRemind.service");
jest.mock("../services/tourChangeRequest.service");
jest.mock("../services/tourChangeDecide.service");
jest.mock("../services/tourRules.service");

const mine = require("../services/tourProgramMine.service");
const days = require("../services/tourProgramDays.service");
const fill = require("../services/tourProgramFill.service");
const sending = require("../services/tourProgramSend.service");
const reviewService = require("../services/tourReview.service");
const comments = require("../services/tourComments.service");
const listService = require("../services/tourProgramList.service");
const remindService = require("../services/tourRemind.service");
const changes = require("../services/tourChangeRequest.service");
const decisions = require("../services/tourChangeDecide.service");
const rulesService = require("../services/tourRules.service");
const controller = require("./tourProgram.controller");
const { USERS } = require("../../test/helpers/apiHarness");

function reqOf(extra = {}) {
  return {
    user: USERS.employee,
    ip: "1.1.1.1",
    get: () => "ua",
    body: {},
    query: {},
    validated: { params: { id: 5, date: "2027-01-05" }, query: { month: "2027-01" } },
    ...extra,
  };
}

function resOf() {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

async function call(handler, req = reqOf()) {
  const res = resOf();
  await controller[handler](req, res);
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
}

describe("tourProgram.controller", () => {
  it("maps the planner's endpoints to the services", async () => {
    // Arrange
    mine.getMine.mockResolvedValue({ program: {} });
    mine.clientsMine.mockResolvedValue({ clients: [] });
    days.saveDay.mockResolvedValue({ program: {} });
    days.clearDay.mockResolvedValue({ program: {} });
    fill.copyLast.mockResolvedValue({ filled: 3 });
    fill.autoFillMonth.mockResolvedValue({ filled: 4 });
    sending.send.mockResolvedValueOnce({ program: { status: "APPROVED" } })
      .mockResolvedValueOnce({ program: { status: "SUBMITTED" } });
    sending.withdraw.mockResolvedValue({ program: {} });
    changes.create.mockResolvedValue({ id: 4 });
    decisions.cancel.mockResolvedValue({ id: 4 });

    // Act
    const results = [];
    // eslint-disable-next-line no-restricted-syntax -- one handler after another
    for (const name of ["getMine", "getMyClients", "saveDay", "clearDay", "copyLast", "autoFill",
      "send", "send", "withdraw", "requestChange", "cancelChange"]) {
      // eslint-disable-next-line no-await-in-loop -- one handler after another
      results.push(await call(name));
    }

    // Assert
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200, 200, 200, 200, 201,
      200]);
    expect(results.map((r) => r.body.message).slice(4, 8)).toEqual([
      "3 days copied.", "4 days filled.", "Plan approved.", "Sent for approval.",
    ]);
    expect(days.saveDay).toHaveBeenCalledWith(expect.objectContaining({ ip: "1.1.1.1" }), "2027-01-05", {});
  });

  it("maps the reviewer's and rules endpoints to the services", async () => {
    // Arrange
    listService.list.mockResolvedValue({ items: [] });
    reviewService.getById.mockResolvedValue({ id: 5 });
    reviewService.review.mockResolvedValueOnce({ status: "APPROVED" })
      .mockResolvedValueOnce({ status: "SENT_BACK" });
    comments.approveMany.mockResolvedValue({ approved: [5], skipped: [] });
    comments.addComment.mockResolvedValue({ id: 9 });
    comments.deleteComment.mockResolvedValue({ id: 9 });
    remindService.remind.mockResolvedValue({ sent: [30], skipped: [] });
    decisions.list.mockResolvedValue({ items: [] });
    decisions.decide.mockResolvedValueOnce({ status: "APPROVED" })
      .mockResolvedValueOnce({ status: "DECLINED" });
    rulesService.getSettings.mockResolvedValue({ rules: {} });
    rulesService.saveSettings.mockResolvedValue({ rules: {} });
    const admin = reqOf({ user: USERS.admin, body: { ids: [5], rules: { sendByDay: 20 } } });

    // Act
    const results = [];
    // eslint-disable-next-line no-restricted-syntax -- one handler after another
    for (const name of ["list", "getOne", "review", "review", "approveMany", "addComment",
      "deleteComment", "remind", "listChanges", "decideChange", "decideChange", "getRules",
      "saveRules"]) {
      // eslint-disable-next-line no-await-in-loop -- one handler after another
      results.push(await call(name, admin));
    }

    // Assert
    expect(results.map((r) => r.body.message).filter(Boolean)).toEqual(expect.arrayContaining([
      "Approved.", "Sent back.", "1 approved.", "Comment added.", "Comment removed.",
      "1 reminded.", "Change approved.", "Change declined.", "Rules saved.",
    ]));
    expect(rulesService.saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 2, userId: 10 }),
      { sendByDay: 20 },
    );
    expect(rulesService.getSettings).toHaveBeenCalledWith(2);
  });
});
