import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { keepStartInViewUntilLoaded } from "./reveal-start";

const TOP = { aboveViewport: -414, visible: 120 } as const;

const resizeReports = new Set<() => void>();

class ReportingResizeObserver implements ResizeObserver {
  private readonly report: () => void;

  constructor(callback: ResizeObserverCallback) {
    this.report = () => callback([], this);
  }

  disconnect() {
    resizeReports.delete(this.report);
  }

  observe() {
    resizeReports.add(this.report);
  }

  unobserve() {
    resizeReports.delete(this.report);
  }
}

function panelAt(top: number) {
  const panel = document.createElement("div");
  const content = document.createElement("p");
  const position = { top };
  const scrollIntoView = vi.fn<(options?: boolean | ScrollIntoViewOptions) => void>();
  panel.append(content);
  panel.scrollIntoView = scrollIntoView;
  const currentRect = () => new DOMRect(0, position.top, 0, 0);
  vi.spyOn(panel, "getBoundingClientRect").mockImplementation(currentRect);

  return {
    moveTo: (next: number) => {
      position.top = next;
      for (const report of [...resizeReports]) report();
    },
    panel,
    scrollIntoView,
    setLoading: (isLoading: boolean) => content.setAttribute("aria-busy", String(isLoading)),
  };
}

beforeEach(() => {
  resizeReports.clear();
  vi.stubGlobal("ResizeObserver", ReportingResizeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("keepStartInViewUntilLoaded", () => {
  it("scrolls to a start that is above the viewport", () => {
    const { panel, scrollIntoView } = panelAt(TOP.aboveViewport);

    keepStartInViewUntilLoaded(panel);

    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: "start" });
  });

  it("leaves a visible start where it is", () => {
    const { panel, scrollIntoView } = panelAt(TOP.visible);

    keepStartInViewUntilLoaded(panel);

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("brings back a start that the loaded content moved away and then lets go", () => {
    const { moveTo, panel, scrollIntoView, setLoading } = panelAt(TOP.visible);
    setLoading(true);
    keepStartInViewUntilLoaded(panel);

    setLoading(false);
    moveTo(TOP.aboveViewport);
    moveTo(TOP.aboveViewport);

    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it.each(["keydown", "pointerdown", "wheel"])(
    "leaves the position to the reader after %s while the content loads",
    (input) => {
      const { moveTo, panel, scrollIntoView, setLoading } = panelAt(TOP.visible);
      setLoading(true);
      keepStartInViewUntilLoaded(panel);

      window.dispatchEvent(new Event(input));
      moveTo(TOP.aboveViewport);

      expect(scrollIntoView).not.toHaveBeenCalled();
    },
  );

  it("stops watching on request", () => {
    const { moveTo, panel, scrollIntoView, setLoading } = panelAt(TOP.visible);
    setLoading(true);
    const stop = keepStartInViewUntilLoaded(panel);

    stop();
    moveTo(TOP.aboveViewport);

    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
