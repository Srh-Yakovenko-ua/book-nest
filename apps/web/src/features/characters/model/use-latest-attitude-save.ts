"use client";

import type { CharacterAttitude, Nullable } from "@app/shared";

import { useRef, useState } from "react";

import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

type AttitudeChoice = { attitude: Nullable<CharacterAttitude> };

type QueuedAttitude = AttitudeChoice & { save: SaveAttitude };

type SaveAttitude = (attitude: Nullable<CharacterAttitude>) => Promise<unknown>;

export function useLatestAttitudeSave({
  save,
  saved,
}: {
  save: SaveAttitude;
  saved: Nullable<CharacterAttitude>;
}) {
  const [chosen, setChosen] = useState<AttitudeChoice | undefined>(undefined);
  const latestChoice = useRef<QueuedAttitude | undefined>(undefined);
  const isSaving = useRef(false);
  const attitude = chosen === undefined ? saved : chosen.attitude;

  async function saveUntilLatest(first: QueuedAttitude) {
    const scope = captureSession();
    isSaving.current = true;
    let sending: QueuedAttitude | undefined = first;
    try {
      while (sending !== undefined && isCurrentSession(scope)) {
        await sending.save(sending.attitude);
        const latest = latestChoice.current;
        const hasNewerChoice: boolean =
          latest !== undefined && latest.attitude !== sending.attitude;
        sending = hasNewerChoice ? latest : undefined;
      }
    } finally {
      latestChoice.current = undefined;
      isSaving.current = false;
      setChosen(undefined);
    }
  }

  function choose(next: Nullable<CharacterAttitude>) {
    if (next === attitude) return;
    const queued = { attitude: next, save };
    latestChoice.current = queued;
    setChosen({ attitude: next });
    if (!isSaving.current) void saveUntilLatest(queued);
  }

  return { attitude, choose };
}
