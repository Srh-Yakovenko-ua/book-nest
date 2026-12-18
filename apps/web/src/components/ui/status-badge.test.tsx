import { describe, expect, it } from "vitest";

import { findStatusDefinition, readingStatuses } from "@/lib/book-status";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import { StatusBadge } from "./status-badge";

const READING = messages.books.readingStatus.options.reading;
const UNKNOWN_LABEL = messages.common.statusUnknown;

function readingEntry() {
  return {
    ...findStatusDefinition({ entries: readingStatuses, value: "reading" }),
    label: READING,
  };
}

function unknownReadingEntry() {
  return {
    ...findStatusDefinition({ entries: readingStatuses, value: "archived" }),
    label: "archived",
  };
}

describe("StatusBadge", () => {
  it("shows the label of a known status", () => {
    renderWithProviders(<StatusBadge entry={readingEntry()} />);

    expect(screen.getByText(READING)).toBeInTheDocument();
  });

  it("names an unrecognised status as unknown instead of echoing its code", () => {
    renderWithProviders(<StatusBadge entry={unknownReadingEntry()} />);

    expect(screen.getByText(UNKNOWN_LABEL)).toBeInTheDocument();
    expect(screen.queryByText("archived")).not.toBeInTheDocument();
  });

  it("announces an unrecognised status as unknown", () => {
    renderWithProviders(
      <StatusBadge aria-label="Статус читання: archived" entry={unknownReadingEntry()} />,
    );

    expect(screen.getByLabelText(UNKNOWN_LABEL)).toBeInTheDocument();
    expect(screen.queryByLabelText("Статус читання: archived")).not.toBeInTheDocument();
  });

  it("keeps the accessible name the caller gave a known status", () => {
    renderWithProviders(
      <StatusBadge aria-label={`Статус читання: ${READING}`} entry={readingEntry()} />,
    );

    expect(screen.getByLabelText(`Статус читання: ${READING}`)).toBeInTheDocument();
  });
});
