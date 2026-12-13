const REVEAL_START = {
  busySelector: '[aria-busy="true"]',
  userInputEvents: ["keydown", "pointerdown", "wheel"],
} as const;

export function isAboveScrollMargin(element: HTMLElement): boolean {
  const scrollMargin = Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
  return element.getBoundingClientRect().top < scrollMargin;
}

export function keepStartInViewUntilLoaded(element: HTMLElement): () => void {
  const userInput = new AbortController();
  const observer = new ResizeObserver(revealStart);

  function revealStart() {
    if (isAboveScrollMargin(element)) element.scrollIntoView({ block: "start" });
    if (element.querySelector(REVEAL_START.busySelector) === null) stop();
  }

  function stop() {
    observer.disconnect();
    userInput.abort();
  }

  for (const event of REVEAL_START.userInputEvents) {
    window.addEventListener(event, stop, { passive: true, signal: userInput.signal });
  }
  observer.observe(element);
  revealStart();

  return stop;
}
