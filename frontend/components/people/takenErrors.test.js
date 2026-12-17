import { act, renderHook } from "@testing-library/react";
import {
  TAKEN, rowProblem, takenError, useTakenErrors,
} from "./takenErrors";

const conflict = (errorCode, message) => ({
  response: { status: 409, data: { success: false, errorCode, message } },
});

describe("takenError", () => {
  it.each([
    ["USERNAME_TAKEN", "username"],
    ["EMAIL_TAKEN", "email"],
  ])("maps %s to the %s field with the default message", (code, field) => {
    // Arrange
    const err = conflict(code, "");

    // Act
    const taken = takenError(err);

    // Assert
    expect(taken).toEqual({ field, message: TAKEN[code].message });
  });

  it("prefers the API message", () => {
    // Arrange
    const err = conflict("EMAIL_TAKEN", "Email ravi@acme.test is already used in Acme.");

    // Act
    const taken = takenError(err);

    // Assert
    expect(taken.message).toBe("Email ravi@acme.test is already used in Acme.");
  });

  it.each([
    ["another error code", conflict("SEAT_LIMIT", "No seats left.")],
    ["a code on another status", { response: { status: 400, data: { errorCode: "EMAIL_TAKEN" } } }],
    ["a network error", new Error("Network Error")],
    ["nothing", undefined],
  ])("ignores %s", (_label, err) => {
    // Act
    const taken = takenError(err);

    // Assert
    expect(taken).toBeNull();
  });
});

describe("useTakenErrors", () => {
  it("shows the message on a field the form has, focuses it and clears it on edit", () => {
    // Arrange
    const input = document.createElement("input");
    input.id = "person-email";
    document.body.appendChild(input);
    const { result } = renderHook(() => useTakenErrors({ email: "person-email" }));

    // Act
    let shown;
    act(() => {
      shown = result.current.showTaken(conflict("EMAIL_TAKEN"));
    });

    // Assert
    expect(shown).toBe(true);
    expect(result.current.fieldErrors.email).toBe(TAKEN.EMAIL_TAKEN.message);
    expect(input).toHaveFocus();
    act(() => result.current.clearField("email"));
    expect(result.current.fieldErrors.email).toBe("");
    input.remove();
  });

  it("leaves a clash on a field the form does not show to the form error", () => {
    // Arrange
    const { result } = renderHook(() => useTakenErrors({ email: "person-email" }));

    // Act
    let shown;
    act(() => {
      shown = result.current.showTaken(conflict("USERNAME_TAKEN"));
    });

    // Assert
    expect(shown).toBe(false);
    expect(result.current.fieldErrors).toEqual({});
  });
});

describe("rowProblem", () => {
  it.each([
    ["the API text", { problem: "Email is not valid." }, "Email is not valid."],
    ["the code message", { errorCode: "USERNAME_TAKEN" }, TAKEN.USERNAME_TAKEN.message],
    ["nothing for a ready row", { status: "ready", problem: null }, ""],
  ])("gives %s", (_label, result, expected) => {
    // Act
    const problem = rowProblem(result);

    // Assert
    expect(problem).toBe(expected);
  });
});
