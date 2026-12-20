import type { Nullable } from "@app/shared";

const TOAST_CLEARANCE = {
  orientationQuery: "(orientation: portrait)",
  property: "--toast-bottom-offset",
  thresholds: [0, 0.25, 0.5, 0.75, 1],
} as const;

export function keepToastsAbove(element: Nullable<HTMLElement>): (() => void) | undefined {
  if (element === null) return undefined;
  return publishObstruction(element);
}

function publishObstruction(element: HTMLElement): () => void {
  const root = document.documentElement;
  const frame = { id: 0 };

  function publish() {
    frame.id = 0;
    const obstruction = visibleObstruction(element);
    if (obstruction === 0) {
      root.style.removeProperty(TOAST_CLEARANCE.property);
      return;
    }
    root.style.setProperty(TOAST_CLEARANCE.property, `${obstruction}px`);
  }

  function schedule() {
    if (frame.id !== 0) return;
    frame.id = requestAnimationFrame(publish);
  }

  const resizeObserver = new ResizeObserver(schedule);
  const intersectionObserver = new IntersectionObserver(schedule, {
    threshold: [...TOAST_CLEARANCE.thresholds],
  });
  const orientation = window.matchMedia(TOAST_CLEARANCE.orientationQuery);
  resizeObserver.observe(element);
  intersectionObserver.observe(element);
  element.addEventListener("animationend", schedule);
  orientation.addEventListener("change", schedule);
  window.addEventListener("resize", schedule);
  window.addEventListener("scroll", schedule, { capture: true, passive: true });
  schedule();

  return () => {
    cancelAnimationFrame(frame.id);
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    element.removeEventListener("animationend", schedule);
    orientation.removeEventListener("change", schedule);
    window.removeEventListener("resize", schedule);
    window.removeEventListener("scroll", schedule, { capture: true });
    root.style.removeProperty(TOAST_CLEARANCE.property);
  };
}

function visibleObstruction(element: HTMLElement): number {
  const viewportHeight = document.documentElement.clientHeight;
  const { bottom, height, top } = element.getBoundingClientRect();
  if (height === 0 || top >= viewportHeight || bottom <= 0) return 0;
  return Math.ceil(viewportHeight - top);
}
