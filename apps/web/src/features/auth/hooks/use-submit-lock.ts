"use client";

import { useRef } from "react";

export function useSubmitLock() {
  const isLockedRef = useRef(false);

  function acquire(): boolean {
    if (isLockedRef.current) return false;
    isLockedRef.current = true;
    return true;
  }

  function release() {
    isLockedRef.current = false;
  }

  return { acquire, release };
}
