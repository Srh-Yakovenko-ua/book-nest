import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockIntersectionObserver, renderWithProviders, waitFor } from "@/test-utils";

import { keepToastsAbove } from "./toast-clearance";

mockIntersectionObserver();

const VIEWPORT_HEIGHT = 800;
const OFFSET_PROPERTY = "--toast-bottom-offset";

const resizeObservers: ResizeObserverStub[] = [];

class ResizeObserverStub {
  readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    resizeObservers.push(this);
  }
  disconnect() {}
  observe() {}
  unobserve() {}
}

const bar = { rect: new DOMRect(0, 700, 320, 100) };

function BulkBar() {
  return <div ref={keepToastsAbove}>Bulk actions</div>;
}

function publishedOffset(): string {
  return document.documentElement.style.getPropertyValue(OFFSET_PROPERTY);
}

function resizeBar() {
  for (const observer of resizeObservers) observer.callback([], observer);
}

beforeEach(() => {
  resizeObservers.length = 0;
  bar.rect = new DOMRect(0, 700, 320, 100);
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(VIEWPORT_HEIGHT);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => bar.rect);
});

afterEach(() => {
  document.documentElement.style.removeProperty(OFFSET_PROPERTY);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("keepToastsAbove", () => {
  it("publishes how far the bar reaches up from the viewport bottom", async () => {
    renderWithProviders(<BulkBar />);

    await waitFor(() => expect(publishedOffset()).toBe("100px"));
  });

  it("rounds a fractional overlap up to a whole pixel", async () => {
    bar.rect = new DOMRect(0, 699.5, 320, 100.5);
    renderWithProviders(<BulkBar />);

    await waitFor(() => expect(publishedOffset()).toBe("101px"));
  });

  it("follows the bar when it grows", async () => {
    renderWithProviders(<BulkBar />);
    await waitFor(() => expect(publishedOffset()).toBe("100px"));

    bar.rect = new DOMRect(0, 640, 320, 160);
    resizeBar();

    await waitFor(() => expect(publishedOffset()).toBe("160px"));
  });

  it("drops the offset once the bar leaves the viewport", async () => {
    renderWithProviders(<BulkBar />);
    await waitFor(() => expect(publishedOffset()).toBe("100px"));

    bar.rect = new DOMRect(0, VIEWPORT_HEIGHT, 320, 100);
    window.dispatchEvent(new Event("resize"));

    await waitFor(() => expect(publishedOffset()).toBe(""));
  });

  it("removes the offset when the bar unmounts", async () => {
    const view = renderWithProviders(<BulkBar />);
    await waitFor(() => expect(publishedOffset()).toBe("100px"));

    view.unmount();

    expect(publishedOffset()).toBe("");
  });

  it("returns no cleanup when there is no element", () => {
    expect(keepToastsAbove(null)).toBeUndefined();
  });
});
