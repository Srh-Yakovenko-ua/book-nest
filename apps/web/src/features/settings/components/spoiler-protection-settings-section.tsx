"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const SPOILER_HELP_POINTS = [
  "manual",
  "limitation",
  "scope",
  "sources",
  "bulk",
  "authorNeutral",
] as const;

export function SpoilerProtectionSettingsSection() {
  const t = useTranslations("settings.spoilerProtection");
  const tCommon = useTranslations("common");
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <Card className="gap-5">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle asChild className="font-heading text-xl leading-section">
            <h2>{t("title")}</h2>
          </CardTitle>
          <Badge variant="success">{t("status")}</Badge>
        </div>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Dialog>
          <DialogTrigger asChild>
            <Button className="h-11 sm:h-8" type="button" variant="secondary">
              <UiIcon name="shield-check" size={16} />
              {t("help.trigger")}
            </Button>
          </DialogTrigger>
          <DialogContent
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              closeButtonRef.current?.focus();
            }}
            showCloseButton={false}
          >
            <DialogHeader className="text-left">
              <DialogTitle>{t("help.trigger")}</DialogTitle>
            </DialogHeader>
            <ul className="flex list-disc flex-col gap-3 pl-5 text-sm leading-relaxed text-foreground">
              {SPOILER_HELP_POINTS.map((point) => (
                <li key={point}>{t(`help.${point}`)}</li>
              ))}
            </ul>
            <DialogFooter>
              <DialogClose asChild>
                <Button ref={closeButtonRef} type="button" variant="secondary">
                  {tCommon("close")}
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
