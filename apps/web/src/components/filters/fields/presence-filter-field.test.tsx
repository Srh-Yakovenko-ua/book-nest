import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { PresenceFilterField } from "./presence-filter-field";

const presence = messages.common.filters.presence;

function optionNames() {
  return within(screen.getByRole("radiogroup"))
    .getAllByRole("radio")
    .map((option) => option.textContent);
}

describe("PresenceFilterField", () => {
  it("offers any, yes and no with the default labels", () => {
    renderWithProviders(<PresenceFilterField onChange={vi.fn()} value={null} />);

    expect(optionNames()).toEqual([presence.any, presence.yes, presence.no]);
  });

  it("leaves the radiogroup unnamed so the surrounding section names it", () => {
    renderWithProviders(<PresenceFilterField onChange={vi.fn()} value={null} />);

    expect(screen.getByRole("radiogroup")).not.toHaveAccessibleName();
  });

  it("uses the custom labels when given", () => {
    renderWithProviders(
      <PresenceFilterField
        labels={{ any: "Будь-які", no: "Без обкладинки", yes: "З обкладинкою" }}
        onChange={vi.fn()}
        value={null}
      />,
    );

    expect(optionNames()).toEqual(["Будь-які", "З обкладинкою", "Без обкладинки"]);
  });

  it.each([
    [null, presence.any],
    [true, presence.yes],
    [false, presence.no],
  ])("checks only the option matching %s", (value, checkedName) => {
    renderWithProviders(<PresenceFilterField onChange={vi.fn()} value={value} />);

    const checked = screen.getAllByRole("radio", { checked: true });

    expect(checked.map((option) => option.textContent)).toEqual([checkedName]);
  });

  it.each([
    [null, presence.yes, true],
    [null, presence.no, false],
    [true, presence.any, null],
  ])("starting from %s, choosing %s publishes %s", async (value, optionName, published) => {
    const onChange = vi.fn();
    renderWithProviders(<PresenceFilterField onChange={onChange} value={value} />);

    await userEvent.click(screen.getByRole("radio", { name: optionName }));

    expect(onChange.mock.calls).toEqual([[published]]);
  });
});
