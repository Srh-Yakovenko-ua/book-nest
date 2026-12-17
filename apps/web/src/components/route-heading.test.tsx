import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import { RouteHeading } from "./route-heading";

describe("RouteHeading", () => {
  it("renders the page heading at level one and moves focus to it on mount", () => {
    renderWithProviders(<RouteHeading>{messages.notFound.title}</RouteHeading>);

    expect(screen.getByRole("heading", { level: 1, name: messages.notFound.title })).toHaveFocus();
  });
});
