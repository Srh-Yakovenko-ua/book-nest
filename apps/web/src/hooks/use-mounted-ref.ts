"use client";

import type { RefObject } from "react";

import { useEffect, useRef } from "react";

export function useMountedRef(): RefObject<boolean> {
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  return mountedRef;
}
