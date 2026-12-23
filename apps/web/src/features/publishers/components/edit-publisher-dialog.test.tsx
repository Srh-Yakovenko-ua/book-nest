import "@testing-library/jest-dom/vitest";

import type { LibraryPublisherDetail, PublisherDuplicateCandidate } from "@app/shared";
import type { ReactNode } from "react";

import { PUBLISHER_NAME_ERROR_CODES } from "@app/shared";
import { useState } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { staleFlags } from "@/test-query-cache";
import {
  createTestQueryClient,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
} from "@/test-utils";

import { publisherKeys } from "../api/publisher-keys";
import { makePublisherDetail } from "../model/publisher.fixtures";
import { EditPublisherDialog } from "./edit-publisher-dialog";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => "/publishers/publisher-1",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let duplicateCandidates: PublisherDuplicateCandidate[];
let respondToCandidates: (url: string) => Promise<Response> | Response;
let respondToDetail: () => Promise<Response> | Response;
let respondToUpdate: () => Promise<Response> | Response;

function EditHarness({ details }: { details: LibraryPublisherDetail }) {
  const [open, setOpen] = useState(true);
  return (
    <EditPublisherDialog
      details={details}
      onCloseAutoFocus={vi.fn()}
      onOpenChange={setOpen}
      open={open}
    />
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function lastPatchBody(): unknown {
  const patchCall = fetchMock.mock.calls
    .filter(([, init]) => init?.method?.toUpperCase() === "PATCH")
    .at(-1);
  return JSON.parse(String(patchCall?.[1]?.body));
}

function renderDialog(details = makePublisherDetail({ isCustom: true, name: "Vivat" })) {
  return renderWithProviders(<EditHarness details={details} />);
}

function shownNotice(): HTMLElement {
  const [notice] = shownNotices();
  if (notice === undefined) throw new Error("no notice is shown");
  return notice;
}

function shownNotices(): HTMLElement[] {
  return screen.queryAllByRole("status").filter((status) => status.textContent !== "");
}

beforeEach(() => {
  duplicateCandidates = [];
  respondToCandidates = () => jsonResponse(duplicateCandidates);
  respondToDetail = () => jsonResponse(makePublisherDetail({ isCustom: true, name: "Vivat" }));
  respondToUpdate = () => jsonResponse(makePublisherDetail({ isCustom: true, name: "Vivat" }));

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "PATCH") return Promise.resolve(respondToUpdate());
    if (String(input).includes("/api/publishers/duplicate-candidates")) {
      return Promise.resolve(respondToCandidates(String(input)));
    }
    if (String(input).includes("/api/publishers/publisher-1")) {
      return Promise.resolve(respondToDetail());
    }
    return Promise.reject(new Error(`unexpected ${method} ${String(input)}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("EditPublisherDialog", () => {
  it("prefills the form with the publisher details", () => {
    renderDialog();

    expect(screen.getByRole("heading", { name: "Редагувати видавництво" })).toBeInTheDocument();
    expect(screen.getByLabelText("Назва")).toHaveValue("Vivat");
  });

  it("requires a name before saving", async () => {
    renderDialog();

    await userEvent.clear(screen.getByLabelText("Назва"));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    expect(await screen.findByText("Назва має містити щонайменше 2 символи")).toBeInTheDocument();
  });

  it("surfaces a duplicate name as a field error on a 409", async () => {
    respondToUpdate = () =>
      jsonResponse({ code: PUBLISHER_NAME_ERROR_CODES.duplicateName, message: "duplicate" }, 409);

    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    expect(await screen.findByText("Видавництво з такою назвою вже існує")).toBeInTheDocument();
  });

  it("names the publisher whose alias already answers to the typed name", async () => {
    duplicateCandidates = [
      {
        id: "publisher-2",
        isCustom: false,
        matchedName: "Vivat Books",
        matchKind: "alias",
        name: "Видавництво Vivat",
      },
    ];

    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва"), " Books");

    expect(await waitFor(shownNotice)).toHaveTextContent(
      "Цю назву вже використовує видавництво «Видавництво Vivat», бо воно також відоме як «Vivat Books»",
    );
    const candidatesUrl = fetchMock.mock.calls
      .map(([input]) => String(input))
      .find((url) => url.includes("/api/publishers/duplicate-candidates"));
    expect(candidatesUrl).toContain("excludePublisherId=publisher-1");
  });

  it("offers a merge when the untouched name already collides", async () => {
    duplicateCandidates = [
      {
        id: "publisher-2",
        isCustom: false,
        matchedName: "Vivat",
        matchKind: "exact",
        name: "Vivat",
      },
    ];

    renderDialog();

    expect(await waitFor(shownNotice)).toHaveTextContent(
      "Таку саму назву має видавництво «Vivat». Їх можна обʼєднати в одне.",
    );
  });

  it("credits the alias when the untouched name collides through one", async () => {
    duplicateCandidates = [
      {
        id: "publisher-2",
        isCustom: false,
        matchedName: "Vivat",
        matchKind: "alias",
        name: "Видавництво Vivat",
      },
    ];

    renderDialog();

    expect(await waitFor(shownNotice)).toHaveTextContent(
      "Таку саму назву має видавництво «Видавництво Vivat», бо воно також відоме як «Vivat». Їх можна обʼєднати в одне.",
    );
  });

  it("switches from the merge wording to the taken wording once a new name is typed", async () => {
    duplicateCandidates = [
      {
        id: "publisher-2",
        isCustom: false,
        matchedName: "Vivat",
        matchKind: "exact",
        name: "Vivat",
      },
    ];

    renderDialog();

    expect(await waitFor(shownNotice)).toHaveTextContent("Таку саму назву має видавництво");

    duplicateCandidates = [
      {
        id: "publisher-3",
        isCustom: false,
        matchedName: "Vivat Books",
        matchKind: "exact",
        name: "Vivat Books",
      },
    ];
    await userEvent.type(screen.getByLabelText("Назва"), " Books");

    await waitFor(() =>
      expect(shownNotice()).toHaveTextContent(
        "Цю назву вже використовує видавництво «Vivat Books»",
      ),
    );
  });

  it("names the publisher that holds the typed name outright", async () => {
    duplicateCandidates = [
      {
        id: "publisher-2",
        isCustom: false,
        matchedName: "Vivat Books",
        matchKind: "exact",
        name: "Vivat Books",
      },
    ];

    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва"), " Books");

    expect(await waitFor(shownNotice)).toHaveTextContent(
      "Цю назву вже використовує видавництво «Vivat Books»",
    );
    expect(screen.queryByText(/також відоме як/)).not.toBeInTheDocument();
  });

  it("drops the previous name's warning while the typed name is still being looked up", async () => {
    duplicateCandidates = [
      {
        id: "publisher-2",
        isCustom: false,
        matchedName: "Vivat",
        matchKind: "exact",
        name: "Vivat",
      },
    ];
    let releaseLookup: (response: Response) => void = () => undefined;
    respondToCandidates = (url) =>
      url.includes("name=Vivat+Books")
        ? new Promise<Response>((resolve) => {
            releaseLookup = resolve;
          })
        : jsonResponse(duplicateCandidates);

    renderDialog();

    expect(await waitFor(shownNotice)).toHaveTextContent("Таку саму назву має видавництво «Vivat»");

    await userEvent.type(screen.getByLabelText("Назва"), " Books");
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([input]) => String(input).includes("name=Vivat+Books")),
      ).toBe(true),
    );

    expect(shownNotices()).toHaveLength(0);

    releaseLookup(
      jsonResponse([
        {
          id: "publisher-3",
          isCustom: false,
          matchedName: "Vivat Books",
          matchKind: "exact",
          name: "Vivat Books",
        },
      ]),
    );

    expect(await waitFor(shownNotice)).toHaveTextContent(
      "Цю назву вже використовує видавництво «Vivat Books»",
    );
  });

  it("stays quiet when only a fuzzy match came back", async () => {
    duplicateCandidates = [
      {
        id: "publisher-2",
        isCustom: false,
        matchedName: null,
        matchKind: "strong",
        name: "Vivat Books",
      },
    ];

    const { queryClient } = renderDialog();

    await userEvent.type(screen.getByLabelText("Назва"), " Books");

    await waitFor(() =>
      expect(
        queryClient.getQueryData(
          publisherKeys.picker.duplicates({
            excludePublisherId: "publisher-1",
            locale: "uk",
            name: "Vivat Books",
          }),
        ),
      ).toEqual(duplicateCandidates),
    );
    expect(shownNotices()).toHaveLength(0);
  });

  it("admits that the duplicate check failed while a new name is being typed", async () => {
    respondToCandidates = () => jsonResponse({ message: "lookup down" }, 500);

    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва"), " Books");

    expect(await waitFor(shownNotice)).toHaveTextContent(
      "Не вдалося перевірити, чи таку назву вже хтось використовує.",
    );
  });

  it("stays quiet about a failed duplicate check while the name is untouched", async () => {
    respondToCandidates = () => jsonResponse({ message: "lookup down" }, 500);

    const { queryClient } = renderDialog();

    await waitFor(() =>
      expect(
        queryClient
          .getQueryCache()
          .getAll()
          .some((query) => query.state.status === "error"),
      ).toBe(true),
    );
    expect(shownNotices()).toHaveLength(0);
  });

  it("confirms a successful save with a toast", async () => {
    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Видавництво оновлено"));
  });

  it("asks to discard unsaved changes when closing a dirty form", async () => {
    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));

    expect(await screen.findByText("Відхилити зміни?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Відхилити зміни" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Продовжити редагування" })).toBeInTheDocument();
  });

  it("cannot be dismissed while the save is pending and closes once it lands", async () => {
    let releaseUpdate: (response: Response) => void = () => undefined;
    respondToUpdate = () =>
      new Promise<Response>((resolve) => {
        releaseUpdate = resolve;
      });
    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Зберегти зміни" })).toBeDisabled(),
    );

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByText("Відхилити зміни?")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Редагувати видавництво" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Скасувати" })).toBeDisabled();

    releaseUpdate(jsonResponse(makePublisherDetail({ isCustom: true, name: "Vivat!" })));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Видавництво оновлено"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("omits an unchanged legacy country code from the payload", async () => {
    renderDialog(makePublisherDetail({ countryCode: "XX", name: "Vivat" }));

    await userEvent.type(screen.getByLabelText("Назва"), " Plus");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const body = lastPatchBody();
    expect(body).toEqual({ name: "Vivat Plus" });
  });

  it("omits an untouched name from the payload", async () => {
    renderDialog(makePublisherDetail({ countryCode: "UA", isCustom: true, name: "Vivat" }));

    await userEvent.click(screen.getByRole("button", { name: "Очистити країну" }));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const body = lastPatchBody();
    expect(body).toEqual({ countryCode: null });
  });

  it("has nothing to save once the name is edited back to the original", async () => {
    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва"), "!");
    await userEvent.clear(screen.getByLabelText("Назва"));
    await userEvent.type(screen.getByLabelText("Назва"), "Vivat");

    expect(screen.getByRole("button", { name: "Зберегти зміни" })).toBeDisabled();
    expect(screen.getByText("Змін немає")).toBeInTheDocument();
  });

  it("sends a country picked through the searchable select", async () => {
    renderDialog(makePublisherDetail({ countryCode: null }));

    await userEvent.click(screen.getByRole("combobox", { name: /Країна/ }));
    await userEvent.type(screen.getByPlaceholderText("Пошук країни"), "Польща");
    await userEvent.click(await screen.findByRole("option", { name: "Польща" }));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(lastPatchBody()).toMatchObject({ countryCode: "PL" });
  });

  it("sends null when the country is cleared", async () => {
    renderDialog(makePublisherDetail({ countryCode: "UA" }));

    await userEvent.click(screen.getByRole("button", { name: "Очистити країну" }));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(lastPatchBody()).toMatchObject({ countryCode: null });
  });

  it("blocks a repeat of a lost save and refreshes only its data once found", async () => {
    const saved = makePublisherDetail({ isCustom: true, name: "Vivat!" });
    const unrelatedKey = ["/api/tags"];
    const queryClient = createTestQueryClient();
    queryClient.setQueryDefaults(publisherKeys.detail("publisher-1"), { gcTime: Infinity });
    queryClient.setQueryDefaults(unrelatedKey, { gcTime: Infinity });
    queryClient.setQueryData(unrelatedKey, {});
    respondToUpdate = () => jsonResponse({ message: "boom" }, 500);
    renderWithProviders(
      <EditHarness details={makePublisherDetail({ isCustom: true, name: "Vivat" })} />,
      { queryClient },
    );

    await userEvent.type(screen.getByLabelText("Назва"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));
    const check = await screen.findByRole("button", { name: "Перевірити результат" });
    expect(screen.getByRole("button", { name: "Зберегти зміни" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Назва"), "{Enter}");
    respondToDetail = () => jsonResponse(saved);
    await userEvent.click(check);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Видавництво оновлено"));
    expect(queryClient.getQueryData(publisherKeys.detail("publisher-1"))).toEqual(saved);
    expect(staleFlags(queryClient, [unrelatedKey])).toEqual([false]);
    expect(
      fetchMock.mock.calls.filter(([, init]) => init?.method?.toUpperCase() === "PATCH"),
    ).toHaveLength(1);
  });

  it("puts the returned detail into the cache after saving", async () => {
    const updated = makePublisherDetail({ name: "Vivat Renamed" });
    respondToUpdate = () => jsonResponse(updated);

    const queryClient = createTestQueryClient();
    queryClient.setQueryDefaults(publisherKeys.detail("publisher-1"), { gcTime: Infinity });
    renderWithProviders(<EditHarness details={makePublisherDetail()} />, { queryClient });

    await userEvent.type(screen.getByLabelText("Назва"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() =>
      expect(queryClient.getQueryData(publisherKeys.detail("publisher-1"))).toEqual(updated),
    );
  });
});
