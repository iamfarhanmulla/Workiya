import { api } from "@/lib/apiClient";
import {
  approveTourPrograms, decideChangeRequest, defaultReviewMonth, getTourRules, inSentence,
  listChangeRequests, listTourPrograms, remindTourPrograms, reviewMonthOptions, saveTourRules,
} from "./tourReview";

jest.mock("@/lib/apiClient", () => ({
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));

const reply = (data) => ({ data: { data } });

describe("tourReview API calls", () => {
  beforeEach(() => jest.clearAllMocks());

  it("reads the list with the picked company only when there is one", async () => {
    // Arrange
    api.get.mockResolvedValue(reply({ items: [] }));

    // Act
    const own = await listTourPrograms({ month: "2027-01", tab: "ALL" });
    await listTourPrograms({ month: "2027-01" }, 4);

    // Assert
    expect(own).toEqual({ items: [] });
    expect(api.get).toHaveBeenNthCalledWith(1, "/tour-programs", {
      params: { month: "2027-01", tab: "ALL" },
    });
    expect(api.get).toHaveBeenNthCalledWith(2, "/tour-programs", {
      params: { month: "2027-01", companyId: 4 },
    });
  });

  it("puts the company in the body of approve, remind and decide", async () => {
    // Arrange
    api.post.mockResolvedValue(reply({ approved: [1], skipped: [] }));

    // Act
    await approveTourPrograms([1, 2], 4);
    await remindTourPrograms("2027-01", [9]);
    await decideChangeRequest(7, { decision: "DECLINE", note: "No" }, 4);

    // Assert
    expect(api.post).toHaveBeenNthCalledWith(1, "/tour-programs/approve", {
      ids: [1, 2], companyId: 4,
    });
    expect(api.post).toHaveBeenNthCalledWith(2, "/tour-programs/remind", {
      month: "2027-01", userIds: [9],
    });
    expect(api.post).toHaveBeenNthCalledWith(3, "/tour-programs/change-requests/7/decide", {
      decision: "DECLINE", note: "No", companyId: 4,
    });
  });

  it("reads change requests and the rules, and saves the rules", async () => {
    // Arrange
    api.get.mockResolvedValue(reply({ items: [] }));
    api.put.mockResolvedValue(reply({ rules: {} }));

    // Act
    await listChangeRequests({ month: "2027-01", status: "PENDING" });
    await getTourRules(3);
    await saveTourRules({ sendByDay: 20 }, 3);

    // Assert
    expect(api.get).toHaveBeenNthCalledWith(1, "/tour-programs/change-requests", {
      params: { month: "2027-01", status: "PENDING" },
    });
    expect(api.get).toHaveBeenNthCalledWith(2, "/tour-program-rules", {
      params: { companyId: 3 },
    });
    expect(api.put).toHaveBeenCalledWith("/tour-program-rules", {
      rules: { sendByDay: 20 }, companyId: 3,
    });
  });
});

describe("tourReview words and months", () => {
  it("puts a word inside a sentence, keeping acronyms", () => {
    // Arrange / Act / Assert
    expect(inSentence("Monthly plan")).toBe("monthly plan");
    expect(inSentence("TP")).toBe("TP");
  });

  it("names months and starts the reviewer on next month", () => {
    // Arrange
    const today = new Date(2026, 11, 17);

    // Act
    const options = reviewMonthOptions(today);

    // Assert
    expect(defaultReviewMonth(today)).toBe("2027-01");
    expect(options).toHaveLength(9);
    expect(options[0]).toEqual({ value: "2027-02", label: "February 2027" });
    expect(options[8].value).toBe("2026-06");
  });
});
