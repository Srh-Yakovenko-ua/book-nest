import type { ReactNode } from "react";

import { UiIcon } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

type FormBannerProps = {
  children: ReactNode;
  className?: string;
  variant: FormBannerVariant;
};

type FormBannerVariant = "error" | "success" | "warning";

const VARIANT_ROLES = {
  error: "alert",
  success: "status",
  warning: undefined,
} as const satisfies Record<FormBannerVariant, "alert" | "status" | undefined>;

const VARIANT_STYLES = {
  error: "border-destructive/30 bg-destructive/10 text-destructive",
  success: "border-success/30 bg-success-soft text-success",
  warning: "border-warning/30 bg-warning-soft text-warning",
} as const satisfies Record<FormBannerVariant, string>;

export function FormBanner({ children, className, variant }: FormBannerProps) {
  return (
    <Alert className={cn(VARIANT_STYLES[variant], className)} role={VARIANT_ROLES[variant]}>
      <UiIcon name={variant === "success" ? "check-circle" : "alert-circle"} size={16} />
      <AlertDescription className="text-current">{children}</AlertDescription>
    </Alert>
  );
}
