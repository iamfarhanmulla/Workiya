import Page from "./page";

jest.mock("./_components/EndDayPage", () => function EndDayPage() {
  return null;
});

describe("end day page", () => {
  it.each([
    [{ id: "41" }, 41],
    [{ id: ["42", "43"] }, 42],
    [{}, null],
    [{ id: "abc" }, null],
  ])("passes the work day id from %j", async (query, id) => {
    // Arrange
    const searchParams = Promise.resolve(query);

    // Act
    const element = await Page({ searchParams });

    // Assert
    expect(element.props.id).toBe(id);
  });
});
