import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen } from "@/test-utils";

import { usePathRouteLayout } from "./use-path-route-layout";

const CONTENT = { first: "first", second: "second" } as const;

const widths = { container: 0, list: 0 };

const resizeListeners = new Set<(target: Element) => void>();

class ControlledResizeObserver implements ResizeObserver {
  private readonly observed = new Set<Element>();

  constructor(callback: ResizeObserverCallback) {
    resizeListeners.add((target) => {
      if (this.observed.has(target)) callback([], this);
    });
  }

  disconnect() {
    this.observed.clear();
  }

  observe(target: Element) {
    this.observed.add(target);
  }

  unobserve(target: Element) {
    this.observed.delete(target);
  }
}

function growList(width: number) {
  widths.list = width;
  notifyResize(pathList());
}

function mountProbe(initialWidths: typeof widths) {
  Object.assign(widths, initialWidths);
  return renderWithProviders(<Probe contentKey={CONTENT.first} />);
}

function notifyResize(target: Element) {
  act(() => resizeListeners.forEach((listener) => listener(target)));
}

function pathList() {
  return screen.getByRole("list");
}

function Probe({ contentKey }: { contentKey: string }) {
  const { containerRef, layout, listRef } = usePathRouteLayout(contentKey);

  return (
    <div ref={containerRef} role="group">
      <ol data-path-layout={layout} ref={listRef}>
        <li />
      </ol>
    </div>
  );
}

function resizeTo(nextWidths: typeof widths) {
  Object.assign(widths, nextWidths);
  notifyResize(screen.getByRole("group"));
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", ControlledResizeObserver);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => widths.container);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(() => widths.list);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resizeListeners.clear();
});

describe("usePathRouteLayout", () => {
  it("lays the path out horizontally when its natural width exactly fits", () => {
    mountProbe({ container: 700, list: 700 });

    expect(pathList()).toHaveAttribute("data-path-layout", "horizontal");
  });

  it("lays the path out vertically when its natural width is one pixel too wide", () => {
    mountProbe({ container: 699, list: 700 });

    expect(pathList()).toHaveAttribute("data-path-layout", "vertical");
  });

  it("stays vertical under 560 px even when the path is narrower", () => {
    mountProbe({ container: 559, list: 300 });

    expect(pathList()).toHaveAttribute("data-path-layout", "vertical");
  });

  it("allows a horizontal layout from 560 px", () => {
    mountProbe({ container: 560, list: 300 });

    expect(pathList()).toHaveAttribute("data-path-layout", "horizontal");
  });

  it("turns vertical when a resize takes the room away", () => {
    mountProbe({ container: 900, list: 700 });

    resizeTo({ container: 699, list: 700 });

    expect(pathList()).toHaveAttribute("data-path-layout", "vertical");
  });

  it("stays vertical after a resize that is still narrower than the remembered width", () => {
    mountProbe({ container: 600, list: 900 });

    resizeTo({ container: 899, list: 600 });

    expect(pathList()).toHaveAttribute("data-path-layout", "vertical");
  });

  it("turns horizontal again once a resize makes room for the remembered width", () => {
    mountProbe({ container: 600, list: 900 });

    resizeTo({ container: 900, list: 600 });

    expect(pathList()).toHaveAttribute("data-path-layout", "horizontal");
  });

  it("keeps the default horizontal layout while the container has no width", () => {
    mountProbe({ container: 0, list: 700 });

    expect(pathList()).toHaveAttribute("data-path-layout", "horizontal");
  });

  it("measures the path when a container without width becomes visible", () => {
    mountProbe({ container: 0, list: 0 });

    resizeTo({ container: 699, list: 700 });

    expect(pathList()).toHaveAttribute("data-path-layout", "vertical");
  });

  it("turns vertical when the path itself outgrows a container that kept its width", () => {
    mountProbe({ container: 900, list: 700 });

    growList(901);

    expect(pathList()).toHaveAttribute("data-path-layout", "vertical");
  });

  it("turns vertical at once for new content that is too wide", () => {
    const view = mountProbe({ container: 900, list: 700 });

    widths.list = 901;
    view.rerender(<Probe contentKey={CONTENT.second} />);

    expect(pathList()).toHaveAttribute("data-path-layout", "vertical");
  });

  it("returns to horizontal in the same list for new content that fits", () => {
    const view = mountProbe({ container: 600, list: 900 });
    const list = pathList();
    expect(list).toHaveAttribute("data-path-layout", "vertical");

    widths.list = 600;
    view.rerender(<Probe contentKey={CONTENT.second} />);

    expect(pathList()).toBe(list);
    expect(list).toHaveAttribute("data-path-layout", "horizontal");
  });

  it("stays vertical for new content that is still too wide", () => {
    const view = mountProbe({ container: 600, list: 900 });

    widths.list = 601;
    view.rerender(<Probe contentKey={CONTENT.second} />);

    expect(pathList()).toHaveAttribute("data-path-layout", "vertical");
  });

  it("measures the room against the width of the new content", () => {
    const view = mountProbe({ container: 600, list: 900 });
    widths.list = 700;
    view.rerender(<Probe contentKey={CONTENT.second} />);

    resizeTo({ container: 700, list: 600 });

    expect(pathList()).toHaveAttribute("data-path-layout", "horizontal");
  });
});
