"use client";

import type { BookStoreLinkView, DeletedBookStoreLinkView } from "@app/shared";

import { MAX_STORE_LINKS_PER_BOOK, STORE_LINK_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { toast } from "sonner";

import type {
  FeedbackMessage,
  FeedbackSession,
  TransientRecoveryReservation,
} from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  reserveTransientRecovery,
  showRecoveryCapacityReached,
  showRecoveryToast,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import {
  useAddStoreLink,
  useDeleteStoreLink,
  usePendingStoreLinkDeleteIds,
} from "../api/use-store-links";

export function useDeleteStoreLinkWithUndo(bookId: string) {
  const t = useTranslations("booksToBuy.storeLinks");
  const tCommon = useTranslations("common");
  const addLink = useAddStoreLink();
  const deleteLink = useDeleteStoreLink();
  const pendingLinkIds = usePendingStoreLinkDeleteIds();
  const submittingLinkIdsRef = useRef(new Set<string>());

  const unknownOutcome = {
    description: tCommon("outcome.unknownDescription"),
    title: tCommon("outcome.unknownTitle"),
  };

  async function restoreLink(receipt: DeletedBookStoreLinkView): Promise<FeedbackMessage> {
    try {
      const link = await addLink.mutateAsync({
        bookId: receipt.bookId,
        payload: { ...receipt.payload, expectedGeneration: receipt.generation },
      });
      return link.outcome === "created"
        ? { title: t("restored"), tone: "success" }
        : { title: t("alreadyPresent"), tone: "info" };
    } catch (error) {
      return restoreFailureMessage(error);
    }
  }

  function restoreFailureMessage(error: unknown): FeedbackMessage {
    const failure = classifyMutationError(error);
    if (failure.kind === "unknown") return { ...unknownOutcome, tone: "warning" };
    switch (failure.error.code) {
      case STORE_LINK_ERROR_CODES.DUPLICATE_URL:
        return { description: t("restoreDuplicate"), title: t("undoError"), tone: "error" };
      case STORE_LINK_ERROR_CODES.MAX_LINKS_REACHED:
        return {
          description: t("restoreMaxLinks", { max: MAX_STORE_LINKS_PER_BOOK }),
          title: t("undoError"),
          tone: "error",
        };
      case STORE_LINK_ERROR_CODES.RETURN_STALE:
        return { description: t("restoreStaleHint"), title: t("restoreStale"), tone: "warning" };
      default:
        return { title: t("undoError"), tone: "error" };
    }
  }

  function announceDeleted({
    link,
    receipt,
    reservation,
    session,
  }: {
    link: BookStoreLinkView;
    receipt: DeletedBookStoreLinkView;
    reservation: TransientRecoveryReservation;
    session: FeedbackSession;
  }) {
    showRecoveryToast({
      action: {
        accessibleLabel: t("undoLink", { store: link.storeName }),
        label: t("undo"),
        pendingTitle: tCommon("pending.returning"),
        run: () => restoreLink(receipt),
      },
      durability: { kind: "transient", reservation },
      message: { title: t("deleted", { store: link.storeName }), tone: "success" },
      session,
      targetKey: `store-link:${receipt.bookId}:${receipt.linkId}`,
    });
  }

  function announceDeleteFailure({ error, session }: { error: unknown; session: FeedbackSession }) {
    if (!isFeedbackSessionCurrent(session)) return;
    if (classifyMutationError(error).kind === "unknown") {
      showUnknownOutcome({ ...unknownOutcome, session });
      return;
    }
    toast.error(t("deleteError"));
  }

  async function deleteAndOfferUndo(link: BookStoreLinkView) {
    const submittingLinkIds = submittingLinkIdsRef.current;
    if (submittingLinkIds.has(link.id)) return;
    const session = captureFeedbackSession();
    const reservation = reserveTransientRecovery(session);
    if (reservation === null) {
      showRecoveryCapacityReached(tCommon("recovery.capacityReached"));
      return;
    }
    submittingLinkIds.add(link.id);
    try {
      const receipt = await deleteLink
        .mutateAsync({ bookId, linkId: link.id })
        .catch((error: unknown) => {
          announceDeleteFailure({ error, session });
          return null;
        })
        .finally(() => submittingLinkIds.delete(link.id));
      if (receipt === null) return;
      announceDeleted({ link, receipt, reservation, session });
    } finally {
      reservation.release();
    }
  }

  return {
    deleteWithUndo: (link: BookStoreLinkView) => {
      void deleteAndOfferUndo(link);
    },
    pendingLinkIds,
  };
}
