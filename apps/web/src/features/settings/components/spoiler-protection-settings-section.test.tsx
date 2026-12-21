import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { SpoilerProtectionSettingsSection } from "./spoiler-protection-settings-section";

const copy = messages.settings.spoilerProtection;
const close = messages.common.close;

const HELP_POINTS = [
  copy.help.manual,
  copy.help.limitation,
  copy.help.scope,
  copy.help.sources,
  copy.help.bulk,
  copy.help.authorNeutral,
];

async function openHelp() {
  await userEvent.click(screen.getByRole("button", { name: copy.help.trigger }));
  return screen.findByRole("dialog", { name: copy.help.trigger });
}

describe("SpoilerProtectionSettingsSection", () => {
  it("states the W01 title, W02 intro and W03 active status", () => {
    renderWithProviders(<SpoilerProtectionSettingsSection />);

    expect(screen.getByRole("heading", { level: 2, name: copy.title })).toBeInTheDocument();
    expect(screen.getByText(copy.description)).toBeInTheDocument();
    expect(screen.getByText(copy.status)).toBeInTheDocument();
  });

  it("offers no switch or checkbox because protection cannot be turned off", () => {
    renderWithProviders(<SpoilerProtectionSettingsSection />);

    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("lists the six help points in the W04 help dialog", async () => {
    renderWithProviders(<SpoilerProtectionSettingsSection />);

    const dialog = await openHelp();

    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(HELP_POINTS);
  });

  it("closes the help from its single W98 Close and returns focus to the help trigger", async () => {
    renderWithProviders(<SpoilerProtectionSettingsSection />);

    const dialog = await openHelp();
    const closeButton = within(dialog).getByRole("button", { name: close });
    expect(closeButton).toHaveFocus();
    await userEvent.click(closeButton);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus();
  });

  it("closes the help on Escape and returns focus to the help trigger", async () => {
    renderWithProviders(<SpoilerProtectionSettingsSection />);

    await openHelp();
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus();
  });
});
