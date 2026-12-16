import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Pagination, { pageList } from "./Pagination";

describe("pageList", () => {
  it("lists every page when there are up to 7", () => {
    // Arrange / Act / Assert
    expect(pageList(1, 1)).toEqual([1]);
    expect(pageList(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps the first, last and current pages with gaps when there are many", () => {
    // Arrange / Act / Assert
    expect(pageList(1, 20)).toEqual([1, 2, 3, 4, 5, "gap-end", 20]);
    expect(pageList(10, 20)).toEqual([1, "gap-start", 9, 10, 11, "gap-end", 20]);
    expect(pageList(20, 20)).toEqual([1, "gap-start", 16, 17, 18, 19, 20]);
  });
});

describe("Pagination", () => {
  it("shows nothing for a single page", () => {
    // Arrange / Act
    const { container } = render(
      <Pagination page={1} pageSize={15} total={10} onPage={() => {}} />,
    );

    // Assert
    expect(container).toBeEmptyDOMElement();
  });

  it("marks the current page and moves to a page number or the next page", async () => {
    // Arrange
    const onPage = jest.fn();
    render(<Pagination page={2} pageSize={15} total={40} onPage={onPage} />);

    // Act
    await userEvent.click(screen.getByRole("button", { name: "Page 3" }));
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    await userEvent.click(screen.getByRole("button", { name: "Page 2" }));

    // Assert
    expect(screen.getByText("Showing 16–30 of 40")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    expect(onPage.mock.calls).toEqual([[3], [3]]);
  });

  it("disables previous on the first page and next on the last", () => {
    // Arrange / Act
    const { rerender } = render(<Pagination page={1} pageSize={10} total={30} onPage={() => {}} />);
    const prevOnFirst = screen.getByRole("button", { name: "Previous page" });
    const prevDisabled = prevOnFirst.disabled;
    rerender(<Pagination page={3} pageSize={10} total={30} onPage={() => {}} />);

    // Assert
    expect(prevDisabled).toBe(true);
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });
});
