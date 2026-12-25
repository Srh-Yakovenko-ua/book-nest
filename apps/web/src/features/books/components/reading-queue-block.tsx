"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Link } from "@/i18n/navigation";

import { useReadingQueuePosition } from "../api/use-reading-queue";
import { canAddToQueue } from "../model/book-reading-action";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";
import { AddToQueueDialog } from "./add-to-queue-dialog";
import { QueueRemovalConfirmDialog } from "./queue-removal-confirm-dialog";

type ReadingQueueBlockProps = {
  book: BookView;
};

export function ReadingQueueBlock({ book }: ReadingQueueBlockProps) {
  const t = useTranslations("books.details.queue");
  const position = useReadingQueuePosition(book);
  const removeFromQueue = useRemoveFromQueueWithUndo();
  const [addOpen, setAddOpen] = useState(false);

  const addButtonRef = useRef<HTMLButtonElement>(null);
  const wasInQueue = useRef(book.isInReadingQueue);
  useEffect(() => {
    const leftQueue = wasInQueue.current && !book.isInReadingQueue;
    wasInQueue.current = book.isInReadingQueue;
    const focusLeftToBody =
      document.activeElement === null || document.activeElement === document.body;
    if (!leftQueue || !focusLeftToBody) return;
    addButtonRef.current?.focus({ preventScroll: true });
  }, [book.isInReadingQueue]);

  return (
    <>
      <Card className="gap-4 shadow-detail-block">
        <CardHeader>
          <CardTitle asChild>
            <h2>{t("title")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {book.isInReadingQueue ? (
            <>
              <StatusBadge
                entry={{
                  icon: "list",
                  label: position === null ? t("inQueue") : t("inQueuePosition", { position }),
                  tone: "info",
                  value: "in_queue",
                }}
              />
              <div className="flex flex-col gap-2 max-sm:gap-y-3">
                <Button asChild size="card" variant="secondary">
                  <Link href="/reading-queue">
                    <UiIcon name="list" size={16} />
                    {t("goToQueue")}
                  </Link>
                </Button>
                <Button
                  disabled={removeFromQueue.isPending}
                  onClick={() => removeFromQueue.request({ book })}
                  size="card"
                  variant="ghost"
                >
                  <UiIcon name="x-circle" size={16} />
                  {t("remove")}
                </Button>
              </div>
            </>
          ) : canAddToQueue({ queued: book.isInReadingQueue, status: book.readingStatus }) ? (
            <Button
              onClick={() => setAddOpen(true)}
              ref={addButtonRef}
              size="card"
              variant="secondary"
            >
              <UiIcon name="bookmark" size={16} />
              {t("add")}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <AddToQueueDialog book={book} context="detail" onOpenChange={setAddOpen} open={addOpen} />
      <QueueRemovalConfirmDialog {...removeFromQueue.confirmDialog} />
    </>
  );
}
