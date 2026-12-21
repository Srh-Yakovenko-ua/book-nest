import type { Nullable, UserView } from "@app/shared";
import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import { act, Fragment } from "react";
import { toast, Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getAuthBridge } from "@/lib/auth-bridge";
import { renderWithProviders, screen, waitFor } from "@/test-utils";

import { recordSessionChange } from "../lib/session-change";
import { useAuthStore } from "../model/auth-store";
import { SessionProvider, useSession } from "./session-provider";

const readers = {
  first: {
    createdAt: "2026-01-01T00:00:00.000Z",
    dateOfBirth: null,
    email: "first-reader@book.nest",
    emailVerified: true,
    id: "6f1c2a3e-8b4d-4e5f-9a6b-1c2d3e4f5a6b",
    name: "First Reader",
    nickname: null,
    role: "user",
  },
  second: {
    createdAt: "2026-02-01T00:00:00.000Z",
    dateOfBirth: null,
    email: "second-reader@book.nest",
    emailVerified: true,
    id: "0b7e9d4c-3f2a-4c1b-8d5e-7a6f5e4d3c2b",
    name: "Second Reader",
    nickname: null,
    role: "user",
  },
} satisfies Record<string, UserView>;

const cachedBooks = {
  data: { items: [{ id: "book-1", title: "The Hobbit" }] },
  queryKey: ["/api/books", "list"],
};

const signOutMarkerKey = "book-nest:sign-out-pending";

const fetchMock = vi.fn();

function fetchSignedInShelfTitle() {
  return Promise.resolve(`${useAuthStore.getState().user?.name ?? "Nobody"}'s shelf`);
}

async function mountSession(content: ReactNode = <span>app</span>) {
  const { queryClient } = renderWithProviders(<SessionProvider>{content}</SessionProvider>);
  await waitFor(() => expect(useAuthStore.getState().status).toBe("unauthenticated"));
  queryClient.setQueryDefaults(cachedBooks.queryKey, { gcTime: Infinity });
  return queryClient;
}

function passPage(type: "pagehide" | "pageshow") {
  act(() => {
    window.dispatchEvent(Object.assign(new Event(type), { persisted: true }));
  });
}

function reportMarkerChange(newValue: Nullable<string>) {
  window.dispatchEvent(new StorageEvent("storage", { key: signOutMarkerKey, newValue }));
}

function ShelfTitle() {
  const { data } = useQuery({ queryFn: fetchSignedInShelfTitle, queryKey: cachedBooks.queryKey });
  return <p>{data}</p>;
}

function SignedInOnly({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const generation = useAuthStore((state) => state.generation);
  return user === null ? null : <Fragment key={generation}>{children}</Fragment>;
}

beforeEach(() => {
  localStorage.clear();
  useAuthStore.setState({ accessToken: null, status: "unauthenticated", user: null });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "POST" && url.endsWith("/api/auth/refresh")) {
      return Promise.resolve(
        new Response(JSON.stringify({ message: "Unauthorized" }), {
          headers: { "Content-Type": "application/json" },
          status: 401,
        }),
      );
    }
    return Promise.reject(new Error(`unexpected fetch: ${url}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("SessionProvider", () => {
  it("drops the cached server data when the server confirms the session is over", async () => {
    const queryClient = await mountSession();
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    queryClient.setQueryData(cachedBooks.queryKey, cachedBooks.data);

    await act(async () => {
      await getAuthBridge()
        ?.refresh()
        .catch(() => undefined);
    });

    expect(useAuthStore.getState().status).toBe("expired");
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it("shows the next reader's shelf in place of the previous reader's", async () => {
    await mountSession(
      <SignedInOnly>
        <ShelfTitle />
      </SignedInOnly>,
    );
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    await screen.findByText("First Reader's shelf");

    act(() => useAuthStore.getState().setSession("token-b", readers.second));

    expect(await screen.findByText("Second Reader's shelf")).toBeInTheDocument();
    expect(screen.queryByText("First Reader's shelf")).not.toBeInTheDocument();
  });

  it("forgets the previous reader's unobserved data when another reader signs in", async () => {
    const queryClient = await mountSession();
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    queryClient.setQueryData(cachedBooks.queryKey, cachedBooks.data);

    act(() => useAuthStore.getState().setSession("token-b", readers.second));

    expect(queryClient.getQueryData(cachedBooks.queryKey)).toBeUndefined();
  });

  it("keeps the cached server data when the same reader gets a rotated token", async () => {
    const queryClient = await mountSession();
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    queryClient.setQueryData(cachedBooks.queryKey, cachedBooks.data);

    act(() => {
      useAuthStore.getState().renewSession("token-a-rotated", { ...readers.first });
    });

    expect(queryClient.getQueryData(cachedBooks.queryKey)).toEqual(cachedBooks.data);
  });

  it("drops the cached server data when the same reader signs in again", async () => {
    const queryClient = await mountSession();
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    queryClient.setQueryData(cachedBooks.queryKey, cachedBooks.data);

    act(() => useAuthStore.getState().setSession("token-b", { ...readers.first }));

    expect(queryClient.getQueryData(cachedBooks.queryKey)).toBeUndefined();
  });

  it("drops what was cached while signed out when a reader signs in", async () => {
    const queryClient = await mountSession();
    queryClient.setQueryData(cachedBooks.queryKey, cachedBooks.data);

    act(() => useAuthStore.getState().setSession("token-a", readers.first));

    expect(queryClient.getQueryData(cachedBooks.queryKey)).toBeUndefined();
  });

  it("ends the session when another tab starts signing out", async () => {
    await mountSession();
    act(() => useAuthStore.getState().setSession("token-a", readers.first));

    act(() => {
      localStorage.setItem(signOutMarkerKey, "other-tab-sign-out");
      reportMarkerChange("other-tab-sign-out");
    });
    expect(useAuthStore.getState()).toMatchObject({ status: "sign-out-unconfirmed", user: null });

    act(() => {
      localStorage.removeItem(signOutMarkerKey);
      reportMarkerChange(null);
    });
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it("ends the session of a tab that hears about a sign-out only after it finished", async () => {
    await mountSession();
    act(() => useAuthStore.getState().setSession("token-a", readers.first));

    act(() => reportMarkerChange("other-tab-sign-out"));
    expect(useAuthStore.getState().status).toBe("authenticated");

    act(() => reportMarkerChange(null));
    expect(useAuthStore.getState()).toMatchObject({ status: "unauthenticated", user: null });
  });

  it("checks a page restored from the browser cache without closing it first", async () => {
    await mountSession(<SignedInOnly>private shelf</SignedInOnly>);
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    expect(screen.getByText("private shelf")).toBeInTheDocument();

    passPage("pagehide");
    passPage("pageshow");

    expect(screen.getByText("private shelf")).toBeInTheDocument();
    await waitFor(() => expect(useAuthStore.getState().status).toBe("expired"));
    expect(screen.queryByText("private shelf")).not.toBeInTheDocument();
  });

  it("closes a restored page at once when the session changed while it was frozen", async () => {
    await mountSession(<SignedInOnly>private shelf</SignedInOnly>);
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    fetchMock.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));

    passPage("pagehide");
    recordSessionChange();
    passPage("pageshow");

    expect(screen.queryByText("private shelf")).not.toBeInTheDocument();
    await waitFor(() => expect(useAuthStore.getState().status).toBe("recovering"));
    expect(useAuthStore.getState()).toMatchObject({ accessToken: null, user: null });
  });
});

describe("SessionProvider toasts", () => {
  const undoToast = { action: "Undo", exitSettleMs: 400, message: "Removed" };
  const undoSpy = vi.fn();

  async function showUndoToast() {
    act(() => {
      toast(undoToast.message, {
        action: { label: undoToast.action, onClick: undoSpy },
        duration: Infinity,
      });
    });
    await screen.findByText(undoToast.message);
  }

  function waitPastToastExit() {
    return act(() => new Promise((resolve) => setTimeout(resolve, undoToast.exitSettleMs)));
  }

  afterEach(() => {
    toast.dismiss();
  });

  it("closes the previous reader's toast without undoing when the reader switches", async () => {
    await mountSession(<Toaster />);
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    await showUndoToast();

    act(() => useAuthStore.getState().setSession("token-b", readers.second));

    await waitFor(() => expect(screen.queryByText(undoToast.message)).not.toBeInTheDocument());
    expect(undoSpy).not.toHaveBeenCalled();
  });

  it("closes the reader's toast when the session ends", async () => {
    await mountSession(<Toaster />);
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    await showUndoToast();

    act(() => useAuthStore.getState().clearSession());

    await waitFor(() => expect(screen.queryByText(undoToast.message)).not.toBeInTheDocument());
  });

  it("closes a toast left from before the reader signed in", async () => {
    await mountSession(<Toaster />);
    await showUndoToast();

    act(() => useAuthStore.getState().setSession("token-a", readers.first));

    await waitFor(() => expect(screen.queryByText(undoToast.message)).not.toBeInTheDocument());
  });

  it("keeps the reader's toast when the same reader gets a rotated token", async () => {
    await mountSession(<Toaster />);
    act(() => useAuthStore.getState().setSession("token-a", readers.first));
    await showUndoToast();

    act(() => {
      useAuthStore.getState().renewSession("token-a-rotated", { ...readers.first });
    });
    await waitPastToastExit();

    expect(screen.getByText(undoToast.message)).toBeInTheDocument();
  });
});
