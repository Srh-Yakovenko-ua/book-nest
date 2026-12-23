import "@testing-library/jest-dom/vitest";
import type { SeriesView } from "@app/shared";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeSeriesView } from "@/features/series/model/series.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import type { SeriesSelection } from "../model/create-book-form";

import { CreateSeriesDialog } from "./create-series-dialog";

const copy = { form: messages.common.form, series: messages.series.dialog };

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToLookup: () => Response;

function addToDraftButton() {
  return screen.getByRole("button", { name: copy.form.deferred.addToDraft });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function pageOf(items: SeriesView[]) {
  return { items, page: 1, pagesCount: 1, pageSize: 50, totalCount: items.length };
}

function renderDialog() {
  const onConfirm = vi.fn<(selection: SeriesSelection) => void>();
  const onOpenChange = vi.fn();
  renderWithProviders(
    <CreateSeriesDialog
      authorSelections={[]}
      initialName="Відьмак"
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open
    />,
  );
  return { onConfirm, onOpenChange };
}

beforeEach(() => {
  respondToLookup = () => jsonResponse(pageOf([]));
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    const url = String(input);
    if (url.startsWith("/api/series")) return Promise.resolve(respondToLookup());
    if (url.startsWith("/api/authors/recent")) return Promise.resolve(jsonResponse([]));
    if (url.startsWith("/api/authors")) return Promise.resolve(jsonResponse(pageOf([])));
    return Promise.resolve(jsonResponse([]));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("deferred CreateSeriesDialog", () => {
  it("adds the series to the book draft without creating it", async () => {
    const { onConfirm, onOpenChange } = renderDialog();

    await userEvent.type(screen.getByLabelText(copy.series.totalBooks), "5");
    await userEvent.click(addToDraftButton());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        draft: expect.objectContaining({ name: "Відьмак", totalBooks: 5 }),
        kind: "new",
      }),
    );
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("asks what to do with a taken name and attaches the existing series only when told", async () => {
    respondToLookup = () =>
      jsonResponse(pageOf([makeSeriesView({ id: "series-1", name: "відьмак" })]));
    const { onConfirm } = renderDialog();

    await userEvent.type(screen.getByLabelText(copy.series.descriptionLabel), "Мій опис");
    await userEvent.click(addToDraftButton());

    expect(await screen.findByText(copy.form.duplicate.series)).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText(copy.series.descriptionLabel)).toHaveValue("Мій опис");

    await userEvent.click(screen.getByRole("button", { name: copy.form.duplicate.rename }));
    expect(screen.getByLabelText(copy.series.name)).toHaveFocus();

    await userEvent.click(addToDraftButton());
    await userEvent.click(
      await screen.findByRole("button", { name: copy.form.duplicate.selectSeries }),
    );
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: "series-1", kind: "existing" }),
    );
  });

  it("keeps the draft when the name could not be checked", async () => {
    respondToLookup = () => jsonResponse({ message: "boom" }, 500);
    const { onConfirm, onOpenChange } = renderDialog();

    await userEvent.click(addToDraftButton());

    expect(await screen.findByText(copy.form.errors.load)).toBeInTheDocument();
    expect(screen.getByLabelText(copy.series.name)).toHaveValue("Відьмак");
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
