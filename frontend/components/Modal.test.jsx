import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Modal from "./Modal";

function renderModal(onClose = jest.fn()) {
  render(
    <>
      <button type="button">Behind</button>
      <Modal
        title="Edit"
        labelId="edit-title"
        onClose={onClose}
        footer={<button type="button">Save</button>}
      >
        <input aria-label="Name" />
      </Modal>
    </>,
  );
  return { onClose, user: userEvent.setup() };
}

describe("Modal", () => {
  it("moves focus into the dialog on open", () => {
    // Arrange / Act
    renderModal();

    // Assert
    expect(screen.getByRole("dialog", { name: "Edit" })).toHaveFocus();
  });

  it("keeps Tab inside the dialog, wrapping at both ends", async () => {
    // Arrange
    const { user } = renderModal();
    screen.getByRole("button", { name: "Save" }).focus();

    // Act
    await user.tab();
    const afterLast = document.activeElement;
    await user.tab({ shift: true });

    // Assert
    expect(afterLast).toBe(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
  });

  it("closes on Escape and marks the key as handled for the shell", async () => {
    // Arrange
    const { onClose, user } = renderModal();
    let handled = null;
    const spy = (e) => {
      handled = e.defaultPrevented;
    };
    window.addEventListener("keydown", spy);

    // Act
    await user.keyboard("{Escape}");
    window.removeEventListener("keydown", spy);

    // Assert
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(handled).toBe(true);
  });

  it("closes on a click on the overlay but not inside the dialog", async () => {
    // Arrange
    const { onClose, user } = renderModal();

    // Act
    await user.click(screen.getByRole("textbox", { name: "Name" }));
    await user.click(screen.getByRole("presentation"));

    // Assert
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
