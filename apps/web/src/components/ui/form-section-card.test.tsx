import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { FormSectionCard } from "./form-section-card";

const SECTION = {
  body: "Publisher and release year",
  subtitle: "Where and when the book came out",
  summary: "Two fields filled",
  title: "Publication details",
};

function getTrigger() {
  return screen.getByRole("button", { name: new RegExp(SECTION.title) });
}

function sectionElement() {
  return screen.getByText((_, element) => element?.tagName === "SECTION");
}

function StatefulCard({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <FormSectionCard
      collapse={{
        onOpenChange: (next) => {
          onOpenChange(next);
          setOpen(next);
        },
        open,
        summary: SECTION.summary,
      }}
      headingLevel={3}
      icon="info"
      subtitle={SECTION.subtitle}
      title={SECTION.title}
    >
      <p>{SECTION.body}</p>
    </FormSectionCard>
  );
}

function StatefulRow() {
  const [open, setOpen] = useState(false);
  return (
    <FormSectionCard
      collapse={{ onOpenChange: setOpen, open, summary: SECTION.summary }}
      headingLevel={4}
      icon="info"
      title={SECTION.title}
      variant="row"
    >
      <p>{SECTION.body}</p>
    </FormSectionCard>
  );
}

describe("FormSectionCard", () => {
  it("shows the title, subtitle and content without a toggle when it does not collapse", () => {
    renderWithProviders(
      <FormSectionCard
        headingLevel={3}
        icon="info"
        subtitle={SECTION.subtitle}
        title={SECTION.title}
      >
        <p>{SECTION.body}</p>
      </FormSectionCard>,
    );

    expect(screen.getByText(SECTION.title)).toBeInTheDocument();
    expect(screen.getByText(SECTION.subtitle)).toBeInTheDocument();
    expect(screen.getByText(SECTION.body)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it.each([3, 4] as const)(
    "heads a static card with a level %i heading named by the title alone",
    (level) => {
      renderWithProviders(
        <FormSectionCard
          headingLevel={level}
          icon="info"
          subtitle={SECTION.subtitle}
          title={SECTION.title}
        >
          <p>{SECTION.body}</p>
        </FormSectionCard>,
      );

      expect(screen.getByRole("heading", { level, name: SECTION.title })).toBeInTheDocument();
    },
  );

  it("wraps the collapsible card toggle in a heading named by the title alone", () => {
    renderWithProviders(<StatefulCard onOpenChange={vi.fn()} />);

    const heading = screen.getByRole("heading", { level: 3, name: SECTION.title });

    expect(within(heading).getByRole("button", { name: SECTION.title })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("wraps the row toggle in a level 4 heading named by the title", () => {
    renderWithProviders(<StatefulRow />);

    const heading = screen.getByRole("heading", { level: 4, name: SECTION.title });

    expect(within(heading).getByRole("button", { name: SECTION.title })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("shows a collapsed header with the summary and hides the content", () => {
    renderWithProviders(<StatefulCard onOpenChange={vi.fn()} />);

    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(getTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(getTrigger()).not.toHaveAttribute("aria-controls");
    expect(screen.getByText(SECTION.summary)).toBeInTheDocument();
    expect(screen.queryByText(SECTION.body)).not.toBeInTheDocument();
  });

  it("names the collapsed header by the title alone and describes it by the subtitle and the summary", () => {
    renderWithProviders(<StatefulCard onOpenChange={vi.fn()} />);

    expect(getTrigger()).toHaveAccessibleName(SECTION.title);
    expect(getTrigger()).toHaveAccessibleDescription(`${SECTION.subtitle} ${SECTION.summary}`);
  });

  it("names the opened header by the title alone and describes it by the subtitle without the summary", async () => {
    renderWithProviders(<StatefulCard onOpenChange={vi.fn()} />);

    await userEvent.click(getTrigger());

    expect(getTrigger()).toHaveAccessibleName(SECTION.title);
    expect(getTrigger()).toHaveAccessibleDescription(SECTION.subtitle);
  });

  it("describes a collapsed header without a subtitle by the summary alone", () => {
    renderWithProviders(
      <FormSectionCard
        collapse={{ onOpenChange: vi.fn(), open: false, summary: SECTION.summary }}
        headingLevel={3}
        icon="info"
        title={SECTION.title}
      >
        <p>{SECTION.body}</p>
      </FormSectionCard>,
    );

    expect(getTrigger()).toHaveAccessibleDescription(SECTION.summary);
  });

  it("opens on click, points the header at the content, then closes on a second click", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(<StatefulCard onOpenChange={onOpenChange} />);
    const trigger = getTrigger();

    await userEvent.click(trigger);

    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls");
    const controlsId = trigger.getAttribute("aria-controls");
    const content = screen.getByText((_, element) => element?.id === controlsId);
    expect(content).toContainElement(screen.getByText(SECTION.body));
    expect(screen.queryByText(SECTION.summary)).not.toBeInTheDocument();

    await userEvent.click(trigger);

    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(SECTION.body)).not.toBeInTheDocument();
    expect(screen.getByText(SECTION.summary)).toBeInTheDocument();
  });

  it("toggles from the keyboard with Enter and Space", async () => {
    renderWithProviders(<StatefulCard onOpenChange={vi.fn()} />);

    await userEvent.tab();
    expect(getTrigger()).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    expect(getTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(SECTION.body)).toBeInTheDocument();

    await userEvent.keyboard(" ");
    expect(getTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(SECTION.body)).not.toBeInTheDocument();
  });

  it("stays closed when the parent keeps open false after a click", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <FormSectionCard
        collapse={{ onOpenChange, open: false, summary: SECTION.summary }}
        headingLevel={3}
        icon="info"
        title={SECTION.title}
      >
        <p>{SECTION.body}</p>
      </FormSectionCard>,
    );

    await userEvent.click(getTrigger());

    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(getTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(SECTION.body)).not.toBeInTheDocument();
    expect(screen.getByText(SECTION.summary)).toBeInTheDocument();
  });

  it("frames the default card with a border and a shadow", () => {
    renderWithProviders(<StatefulCard onOpenChange={vi.fn()} />);

    expect(sectionElement()).toHaveClass("border");
    expect(sectionElement()).toHaveClass("shadow-detail-block");
  });

  it("draws the row variant without the card border or shadow", () => {
    renderWithProviders(<StatefulRow />);

    expect(sectionElement()).not.toHaveClass("border");
    expect(sectionElement()).not.toHaveClass("shadow-detail-block");
  });

  it("names the row trigger by the title and describes it by the summary only while collapsed", async () => {
    renderWithProviders(<StatefulRow />);

    expect(getTrigger()).toHaveAccessibleName(SECTION.title);
    expect(getTrigger()).toHaveAccessibleDescription(SECTION.summary);

    await userEvent.click(getTrigger());

    expect(getTrigger()).toHaveAccessibleName(SECTION.title);
    expect(getTrigger()).not.toHaveAccessibleDescription();
  });

  it("expands the row on click to show the content and collapses it on a second click", async () => {
    renderWithProviders(<StatefulRow />);

    expect(getTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(SECTION.body)).not.toBeInTheDocument();

    await userEvent.click(getTrigger());

    expect(getTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(SECTION.body)).toBeInTheDocument();

    await userEvent.click(getTrigger());

    expect(getTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(SECTION.body)).not.toBeInTheDocument();
  });
});
