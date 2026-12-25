"use client";

import type { Nullable } from "@app/shared";

import { MEDIA_MAX_UPLOAD_BYTES, MEDIA_MAX_UPLOAD_MB } from "@app/shared";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ACCEPT_ATTR,
  ACCEPTED_IMAGE_TYPES,
  discardUploadedMedia,
  hasOpenDialog,
  type ImageUploadError,
  imageUploadErrorOf,
  isDecodableImage,
  normalizeImageFile,
  useUploadMedia,
} from "@/features/media";
import { useMountedRef } from "@/hooks/use-mounted-ref";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { cn } from "@/lib/utils";

export type CharacterImageUpload = {
  mediaId: string;
  previewUrl: string;
};

type CharacterImageFieldProps = {
  alt: string;
  fallbackText: string;
  onPendingChange: (isPending: boolean) => void;
  onUpload: (upload: CharacterImageUpload) => void;
  previewUrl: Nullable<string>;
  reset?: CharacterImageReset;
  uploadLabel: string;
};

type CharacterImageReset = {
  label: string;
  onReset: () => void;
  tooltip: string;
};

type ImageOutcome =
  | { error: ImageUploadError; kind: "failed"; retryFile: Nullable<File> }
  | { kind: "uploaded"; upload: CharacterImageUpload };

export function CharacterImageField({
  alt,
  fallbackText,
  onPendingChange,
  onUpload,
  previewUrl,
  reset,
  uploadLabel,
}: CharacterImageFieldProps) {
  const t = useTranslations("books.cover");
  const tEdit = useTranslations("characters.edit");
  const tMedia = useTranslations("common.form.media");
  const tStates = useTranslations("characters.states");
  const mountedRef = useMountedRef();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isRunningRef = useRef(false);
  const dragDepth = useRef(0);
  const uploadMedia = useUploadMedia();
  const hintId = useId();
  const errorId = useId();
  const [isDragOver, setIsDragOver] = useState(false);
  const [isPending, setPending] = useState(false);
  const [failure, setFailure] = useState<Nullable<Extract<ImageOutcome, { kind: "failed" }>>>(null);
  const retryFile = failure?.retryFile ?? null;
  const reportPending = useEffectEvent(onPendingChange);

  useEffect(() => {
    reportPending(isPending);
  }, [isPending]);

  useEffect(() => () => reportPending(false), []);

  async function run(attempt: () => Promise<ImageOutcome>) {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    const session = captureSession();
    setFailure(null);
    setPending(true);
    const outcome = await attempt();
    isRunningRef.current = false;
    if (!mountedRef.current) {
      if (outcome.kind === "uploaded" && isCurrentSession(session)) {
        discardUploadedMedia(outcome.upload.mediaId);
      }
      return;
    }
    commitThenFocusFirstButton(() => {
      setPending(false);
      if (!isCurrentSession(session)) return;
      if (outcome.kind === "failed") setFailure(outcome);
      else onUpload(outcome.upload);
    });
  }

  async function prepareAndUpload(file: File): Promise<ImageOutcome> {
    if (file.size > MEDIA_MAX_UPLOAD_BYTES) return refusal("size");
    let normalized: File;
    try {
      normalized = await normalizeImageFile(file);
    } catch {
      return refusal("decode");
    }
    if (!ACCEPTED_IMAGE_TYPES.includes(normalized.type)) return refusal("type");
    if (!(await isDecodableImage(normalized))) return refusal("decode");
    return upload(normalized);
  }

  async function upload(file: File): Promise<ImageOutcome> {
    try {
      const media = await uploadMedia.mutateAsync({ file, kind: "avatar" });
      return {
        kind: "uploaded",
        upload: { mediaId: media.id, previewUrl: media.urls.card },
      };
    } catch (failed) {
      const error = imageUploadErrorOf(failed);
      return { error, kind: "failed", retryFile: error === "network" ? file : null };
    }
  }

  function pickFile(file: File | undefined) {
    if (file !== undefined) void run(() => prepareAndUpload(file));
  }

  function acceptsDroppedFiles(dataTransfer: DataTransfer): boolean {
    return !isPending && dataTransfer.types.includes("Files");
  }

  function endDrag() {
    dragDepth.current = 0;
    setIsDragOver(false);
  }

  function commitThenFocusFirstButton(commit: () => void) {
    flushSync(commit);
    focusFirstButtonUnlessFocusIsElsewhere(containerRef.current);
  }

  return (
    <div
      className={cn(
        "group/image-field -m-2 flex items-center gap-4 rounded-xl p-2 transition-[background-color,box-shadow] duration-200 ease-out",
        isDragOver && "bg-accent/40 ring-2 ring-accent-border",
      )}
      onDragEnter={(event) => {
        event.preventDefault();
        if (!acceptsDroppedFiles(event.dataTransfer)) return;
        dragDepth.current += 1;
        setIsDragOver(true);
      }}
      onDragLeave={() => {
        dragDepth.current -= 1;
        if (dragDepth.current <= 0) endDrag();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!acceptsDroppedFiles(event.dataTransfer)) event.dataTransfer.dropEffect = "none";
      }}
      onDrop={(event) => {
        event.preventDefault();
        endDrag();
        pickFile(event.dataTransfer.files[0]);
      }}
      onPaste={(event) => {
        if (isPending || hasOpenDialog()) return;
        const image = Array.from(event.clipboardData.files).find((file) =>
          file.type.startsWith("image/"),
        );
        if (image === undefined) return;
        event.preventDefault();
        pickFile(image);
      }}
      ref={containerRef}
    >
      <Avatar className="size-16 bg-gradient-to-br from-accent-border to-primary text-primary-foreground">
        {previewUrl === null ? null : <AvatarImage alt={alt} src={previewUrl} />}
        <AvatarFallback className="bg-transparent font-heading text-2xl font-bold text-primary-foreground">
          {fallbackText.trim().charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        <div className="flex flex-wrap items-center gap-2 max-sm:gap-y-3">
          <Button
            aria-describedby={failure === null ? hintId : `${errorId} ${hintId}`}
            aria-invalid={failure !== null}
            disabled={isPending}
            loading={isPending}
            onClick={() => inputRef.current?.click()}
            size="sm"
            type="button"
            variant="secondary"
          >
            <UiIcon name="upload" size={16} />
            {uploadLabel}
          </Button>
          {retryFile === null ? null : (
            <Button
              onClick={() => void run(() => upload(retryFile))}
              size="sm"
              type="button"
              variant="secondary"
            >
              <UiIcon name="refresh" size={16} />
              {tStates("retry")}
            </Button>
          )}
          {reset === undefined ? null : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  disabled={isPending}
                  onClick={() =>
                    commitThenFocusFirstButton(() => {
                      setFailure(null);
                      reset.onReset();
                    })
                  }
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  <UiIcon name="trash" size={16} />
                  {reset.label}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{reset.tooltip}</TooltipContent>
            </Tooltip>
          )}
        </div>
        <FieldError
          error={
            failure === null
              ? undefined
              : { message: tMedia(failure.error, { max: MEDIA_MAX_UPLOAD_MB }) }
          }
          id={errorId}
        />
        <div role="status">
          {isPending ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in">
              <Spinner size="sm" />
              {tEdit("portraitUploading")}
            </p>
          ) : null}
        </div>
        <p
          className={cn(
            "text-xs text-muted-foreground",
            !isDragOver && "sr-only group-focus-within/image-field:not-sr-only",
          )}
          id={hintId}
        >
          {isDragOver ? tEdit("imageDropHint") : t("upload.paste")}
        </p>
      </div>
      <input
        accept={ACCEPT_ATTR}
        aria-label={uploadLabel}
        className="hidden"
        onChange={(event) => {
          pickFile(event.target.files?.[0]);
          event.target.value = "";
        }}
        ref={inputRef}
        type="file"
      />
    </div>
  );
}

function focusFirstButtonUnlessFocusIsElsewhere(container: Nullable<HTMLElement>) {
  if (container === null) return;
  const focused = document.activeElement;
  const focusIsElsewhere = focused !== document.body && !container.contains(focused);
  if (focusIsElsewhere) return;
  container.querySelector<HTMLElement>("button:not([tabindex='-1']):not(:disabled)")?.focus();
}

function refusal(error: ImageUploadError): ImageOutcome {
  return { error, kind: "failed", retryFile: null };
}
