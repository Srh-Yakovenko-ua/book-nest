import { useEffectEvent, useLayoutEffect, useRef } from "react";

export function useRefocusWhenRemoved<T extends HTMLElement>(refocus: () => void) {
  const containerRef = useRef<T>(null);
  const refocusIfLost = useEffectEvent(() => {
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    refocus();
  });

  useLayoutEffect(() => {
    const container = containerRef.current;
    return () => {
      if (!container?.contains(document.activeElement)) return;
      requestAnimationFrame(() => refocusIfLost());
    };
  }, []);

  return containerRef;
}
