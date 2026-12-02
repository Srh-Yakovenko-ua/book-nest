import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import { GraphPersonDenseNotice } from "./graph-person-dense-notice";

const copy = messages.relationships.workspace;

describe("GraphPersonDenseNotice", () => {
  it("announces the crowded map notice in a single status region", () => {
    renderWithProviders(<GraphPersonDenseNotice visible />);

    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent(copy.notices.overBudget);
  });

  it("announces nothing beside the notice text", () => {
    renderWithProviders(<GraphPersonDenseNotice visible />);

    expect(screen.getByRole("status").textContent).toBe(copy.notices.overBudget);
  });

  it("keeps an empty status region mounted while the notice is hidden", () => {
    renderWithProviders(<GraphPersonDenseNotice visible={false} />);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("shows no notice text while the notice is hidden", () => {
    renderWithProviders(<GraphPersonDenseNotice visible={false} />);

    expect(screen.queryByText(copy.notices.overBudget)).not.toBeInTheDocument();
  });

  it("announces the notice in the status region that was already mounted", () => {
    const { rerender } = renderWithProviders(<GraphPersonDenseNotice visible={false} />);
    const statusBeforeNotice = screen.getByRole("status");

    rerender(<GraphPersonDenseNotice visible />);

    expect(screen.getByRole("status")).toBe(statusBeforeNotice);
    expect(statusBeforeNotice).toHaveTextContent(copy.notices.overBudget);
  });
});
