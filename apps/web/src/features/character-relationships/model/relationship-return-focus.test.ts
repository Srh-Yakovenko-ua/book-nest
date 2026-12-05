import { afterEach, describe, expect, it } from "vitest";

import { focusedElement, focusedElementOutside } from "./relationship-return-focus";

function mountButton(parent: HTMLElement = document.body): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  parent.append(button);
  return button;
}

function mountSection(): HTMLElement {
  const section = document.createElement("section");
  document.body.append(section);
  return section;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("focusedElement", () => {
  it("returns the element that has focus", () => {
    mountButton();
    const focused = mountButton();
    focused.focus();

    expect(focusedElement()).toBe(focused);
  });

  it("returns null once focus is back on the page body", () => {
    const button = mountButton();
    button.focus();
    button.blur();

    expect(focusedElement()).toBeNull();
  });
});

describe("focusedElementOutside", () => {
  it("returns the focused element when it sits outside the container", () => {
    const container = mountSection();
    mountButton(container);
    const outside = mountButton();
    outside.focus();

    expect(focusedElementOutside(container)).toBe(outside);
  });

  it("returns null when focus is inside the container", () => {
    const container = mountSection();
    mountButton(container).focus();

    expect(focusedElementOutside(container)).toBeNull();
  });

  it("returns null when the container itself has focus", () => {
    const container = mountButton();
    container.focus();

    expect(focusedElementOutside(container)).toBeNull();
  });

  it("returns null when focus is on the page body", () => {
    const container = mountSection();
    const button = mountButton();
    button.focus();
    button.blur();

    expect(focusedElementOutside(container)).toBeNull();
  });
});
