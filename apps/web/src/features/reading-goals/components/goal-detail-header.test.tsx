import type { ReadingGoalSourceListState } from "@app/shared";
import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import { makeReadingGoalDetail } from "../model/reading-goals.fixtures";
import { GoalDetailHeader } from "./goal-detail-header";

const meta = messages.goals.detail.meta;
const SOURCE = { id: "5b0c8f7e-3d1a-4c2b-9e6f-1a2b3c4d5e6f", name: "Книги на осінь" };

function showHeader(sourceListState: ReadingGoalSourceListState | undefined) {
  const goal = makeReadingGoalDetail({ list: SOURCE, sourceListState });
  renderWithProviders(
    <NuqsTestingAdapter hasMemory>
      <GoalDetailHeader actions={null} goal={goal} />
    </NuqsTestingAdapter>,
  );
}

describe("GoalDetailHeader source list", () => {
  it("links an active source list to its page", () => {
    showHeader("active");

    expect(screen.getByRole("link", { name: SOURCE.name })).toHaveAttribute(
      "href",
      "/lists/5b0c8f7e-3d1a-4c2b-9e6f-1a2b3c4d5e6f",
    );
  });

  it("sends a trashed source list to the lists in the trash", () => {
    showHeader("trashed");

    expect(screen.getByRole("link", { name: meta.sourceInTrash })).toHaveAttribute(
      "href",
      "/trash?type=book_list",
    );
    expect(screen.queryByRole("link", { name: SOURCE.name })).not.toBeInTheDocument();
  });

  it("says a missing source list was deleted without linking anywhere", () => {
    showHeader("missing");

    expect(screen.getByText(meta.sourceMissing)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: meta.sourceMissing })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: SOURCE.name })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: meta.sourceInTrash })).not.toBeInTheDocument();
  });

  it.each<ReadingGoalSourceListState | undefined>(["unavailable", undefined])(
    "names a %s source list without a link",
    (sourceListState) => {
      showHeader(sourceListState);

      expect(screen.getByText(meta.listName.replace("{name}", SOURCE.name))).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: SOURCE.name })).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: meta.sourceInTrash })).not.toBeInTheDocument();
    },
  );
});
