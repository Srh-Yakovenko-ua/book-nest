"use client";

import { UiIcon } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function RelationshipFormRootError({ message }: { message: string | undefined }) {
  if (message === undefined || message === "") return null;

  return (
    <Alert className="rounded-xl border-error bg-error-soft px-3 py-2.5 text-error">
      <UiIcon name="alert-circle" size={16} />
      <AlertDescription className="wrap-break-word text-foreground">{message}</AlertDescription>
    </Alert>
  );
}
