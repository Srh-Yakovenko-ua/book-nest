import type { Nullable } from "@app/shared";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  type RenderOptions,
  type RenderResult,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";
import messages from "@/messages/uk.json";

type IntersectionObserverRecord = {
  callback: IntersectionObserverCallback;
  elements: Element[];
  instance: IntersectionObserver;
  reportedVisibility: Nullable<boolean>;
};

type RenderProvidersOptions = Omit<RenderOptions, "wrapper"> & {
  queryClient?: QueryClient;
};

type ViewportControls = {
  enterViewport: () => void;
  leaveViewportWithoutNotifying: () => void;
};

export function createTestQueryClient({ staleTime = 0 }: { staleTime?: number } = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { gcTime: 0, retry: false, staleTime },
    },
  });
}

export function mockIntersectionObserver(): ViewportControls {
  const observers: IntersectionObserverRecord[] = [];
  const viewport = { isVisible: false };

  function notify(record: IntersectionObserverRecord, targets: Element[]) {
    if (targets.length === 0) return;
    const entries = targets.map(
      (target) => ({ isIntersecting: viewport.isVisible, target }) as IntersectionObserverEntry,
    );
    record.reportedVisibility = viewport.isVisible;
    record.callback(entries, record.instance);
  }

  class IntersectionObserverStub implements IntersectionObserver {
    readonly root: Nullable<Document | Element> = null;
    readonly rootMargin: string = "";
    readonly scrollMargin: string = "";
    readonly thresholds: readonly number[] = [];
    private readonly record: IntersectionObserverRecord;

    constructor(callback: IntersectionObserverCallback) {
      this.record = { callback, elements: [], instance: this, reportedVisibility: null };
      observers.push(this.record);
    }

    disconnect() {
      const index = observers.indexOf(this.record);
      if (index >= 0) observers.splice(index, 1);
    }

    observe(element: Element) {
      this.record.elements.push(element);
      notify(this.record, [element]);
    }

    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }

    unobserve(element: Element) {
      this.record.elements = this.record.elements.filter((observed) => observed !== element);
    }
  }

  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", IntersectionObserverStub);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    observers.length = 0;
    viewport.isVisible = false;
  });

  return {
    enterViewport() {
      viewport.isVisible = true;
      act(() => {
        for (const observer of [...observers]) {
          if (observer.reportedVisibility === viewport.isVisible) continue;
          notify(observer, observer.elements);
        }
      });
    },
    leaveViewportWithoutNotifying() {
      viewport.isVisible = false;
    },
  };
}

export function renderWithProviders(
  ui: ReactElement,
  { queryClient, ...options }: RenderProvidersOptions = {},
): RenderResult & { queryClient: QueryClient } {
  const client = queryClient ?? createTestQueryClient();

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uk" messages={messages}>
        <QueryClientProvider client={client}>
          <TooltipProvider>{children}</TooltipProvider>
        </QueryClientProvider>
      </NextIntlClientProvider>
    );
  }

  const result = render(ui, { wrapper: Wrapper, ...options });
  return { ...result, queryClient: client };
}

export { cleanup, fireEvent, render, screen, userEvent, waitFor, within };
