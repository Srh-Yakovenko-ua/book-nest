import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  toGuidedStartLayout,
  toPathLayout,
  toPersonWidthClass,
  toWorkspaceWidthClass,
  useWorkspaceWidthClass,
} from "./use-workspace-width-class";

class SilentResizeObserver {
  disconnect = vi.fn();
  observe = vi.fn();
  unobserve = vi.fn();
}

function mountWorkspace(clientWidth: number): HTMLElement {
  const workspace = document.createElement("div");
  Object.defineProperty(workspace, "clientWidth", { configurable: true, value: clientWidth });
  document.body.append(workspace);
  return workspace;
}

describe("toPersonWidthClass", () => {
  it.each([
    { innerWidth: 639, widthClass: "compact" },
    { innerWidth: 640, widthClass: "medium" },
    { innerWidth: 1180, widthClass: "medium" },
    { innerWidth: 1191, widthClass: "medium" },
    { innerWidth: 1192, widthClass: "wide" },
    { innerWidth: 1206, widthClass: "wide" },
    { innerWidth: 1280, widthClass: "wide" },
    { innerWidth: 1600, widthClass: "wide" },
  ])("classifies an inner width of $innerWidth px as $widthClass", ({ innerWidth, widthClass }) => {
    expect(toPersonWidthClass(innerWidth)).toBe(widthClass);
  });
});

describe("toWorkspaceWidthClass", () => {
  it.each([
    { width: 639, widthClass: "compact" },
    { width: 640, widthClass: "medium" },
    { width: 1179, widthClass: "medium" },
    { width: 1180, widthClass: "wide" },
    { width: 1231, widthClass: "wide" },
  ])("classifies a width of $width px as $widthClass", ({ width, widthClass }) => {
    expect(toWorkspaceWidthClass(width)).toBe(widthClass);
  });
});

describe("toGuidedStartLayout", () => {
  it.each([
    { innerWidth: 639, layout: "single" },
    { innerWidth: 640, layout: "single" },
    { innerWidth: 971, layout: "single" },
    { innerWidth: 972, layout: "split" },
    { innerWidth: 1046, layout: "split" },
    { innerWidth: 1280, layout: "split" },
  ])(
    "lays the guided start out as $layout at an inner width of $innerWidth px",
    ({ innerWidth, layout }) => {
      expect(toGuidedStartLayout(innerWidth)).toBe(layout);
    },
  );
});

describe("toPathLayout", () => {
  it.each([
    { innerWidth: 375, layout: "single" },
    { innerWidth: 900, layout: "single" },
    { innerWidth: 935, layout: "single" },
    { innerWidth: 936, layout: "split" },
    { innerWidth: 1280, layout: "split" },
  ])(
    "lays the path search out as $layout at an inner width of $innerWidth px",
    ({ innerWidth, layout }) => {
      expect(toPathLayout(innerWidth)).toBe(layout);
    },
  );

  it.each([
    { innerWidth: 911, layout: "single" },
    { innerWidth: 912, layout: "split" },
    { innerWidth: 935, layout: "split" },
  ])(
    "leaves an open split as $layout when a page scrollbar narrows it to $innerWidth px",
    ({ innerWidth, layout }) => {
      expect(toPathLayout(innerWidth, "split")).toBe(layout);
    },
  );
});

describe("useWorkspaceWidthClass", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", SilentResizeObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("classifies a laid-out workspace before the first resize callback", () => {
    const workspace = mountWorkspace(1280);
    const { result } = renderHook(() => useWorkspaceWidthClass());

    act(() => result.current.ref(workspace));

    expect(result.current).toMatchObject({
      guidedStartLayout: "split",
      pathLayout: "split",
      personWidthClass: "wide",
      widthClass: "wide",
    });
  });

  it.each([
    { clientWidth: 935, guidedStartLayout: "single", pathLayout: "single" },
    { clientWidth: 936, guidedStartLayout: "single", pathLayout: "split" },
    { clientWidth: 971, guidedStartLayout: "single", pathLayout: "split" },
    { clientWidth: 972, guidedStartLayout: "split", pathLayout: "split" },
  ])(
    "lays a workspace of $clientWidth px out as $pathLayout for the path and $guidedStartLayout for the guided start",
    ({ clientWidth, guidedStartLayout, pathLayout }) => {
      const workspace = mountWorkspace(clientWidth);
      const { result } = renderHook(() => useWorkspaceWidthClass());

      act(() => result.current.ref(workspace));

      expect(result.current).toMatchObject({ guidedStartLayout, pathLayout });
    },
  );

  it("keeps the default classes while the workspace has no width yet", () => {
    const workspace = mountWorkspace(0);
    const { result } = renderHook(() => useWorkspaceWidthClass());

    act(() => result.current.ref(workspace));

    expect(result.current).toMatchObject({
      guidedStartLayout: "single",
      pathLayout: "single",
      personWidthClass: "medium",
      widthClass: "medium",
    });
  });
});
