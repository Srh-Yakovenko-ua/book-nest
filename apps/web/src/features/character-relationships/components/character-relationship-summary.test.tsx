import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { CharacterRelationshipSummaryView } from "./character-relationship-summary";

import { CharacterRelationshipSummary } from "./character-relationship-summary";

const copy = messages.relationships;

function summaryIn(summary: CharacterRelationshipSummaryView) {
  return (
    <CharacterRelationshipSummary
      onCreate={vi.fn()}
      onOpenCategory={vi.fn()}
      scopeKind="global"
      summary={summary}
    />
  );
}

describe("CharacterRelationshipSummary retry", () => {
  it("keeps keyboard focus in the summary from the retry to the loaded relationships", async () => {
    const onRetry = vi.fn<() => void>();
    const { rerender } = renderWithProviders(summaryIn({ kind: "error", onRetry }));

    await userEvent.tab();
    expect(screen.getByRole("button", { name: copy.list.error.retry })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    rerender(summaryIn({ kind: "pending" }));

    expect(onRetry).toHaveBeenCalledOnce();
    expect(document.body).not.toHaveFocus();

    rerender(
      summaryIn({
        categoryCounts: null,
        kind: "ready",
        relatedCharacterCount: 2,
        relationshipCount: 3,
      }),
    );
    await userEvent.tab();

    expect(
      screen.getByRole("button", { name: copy.summary.all.replace("{count}", "3") }),
    ).toHaveFocus();
  });
});
