"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { LOAN_PAGES } from "@/features/loans";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";

import type {
  OwnershipMutation,
  useOwnershipDirectCommand,
} from "../hooks/use-ownership-direct-command";
import type { OwnershipCommand, OwnershipFormCommand } from "../model/book-ownership-action";

import { OWNERSHIP_COMMAND_ICONS, ownershipCommandPlan } from "../model/book-ownership-action";

type CommandAction =
  | { command: OwnershipFormCommand; kind: "form" }
  | { href: string; kind: "link" }
  | { kind: "direct"; mutation: OwnershipMutation };

type CommandVariant = "default" | "ghost" | "secondary";

type OwnershipCommandListProps = {
  book: BookView;
  direct: ReturnType<typeof useOwnershipDirectCommand>;
  onDirectSuccess?: () => void;
  onOpenForm: (command: OwnershipFormCommand) => void;
};

export function OwnershipCommandList({
  book,
  direct,
  onDirectSuccess,
  onOpenForm,
}: OwnershipCommandListProps) {
  const t = useTranslations("books.ownershipActions");
  const plan = ownershipCommandPlan(book);
  const isBusy = direct.pending !== null;

  function renderCommand({
    command,
    variant,
  }: {
    command: OwnershipCommand;
    variant: CommandVariant;
  }) {
    const label = t(`commands.${command}`);
    const icon = <UiIcon name={OWNERSHIP_COMMAND_ICONS[command]} size={16} />;
    const action = commandAction({ book, command });

    switch (action.kind) {
      case "direct": {
        const isPending = direct.pending === action.mutation;
        return (
          <Button
            className="w-full"
            disabled={isBusy}
            key={command}
            loading={isPending}
            onClick={() =>
              direct.run({ bookId: book.id, mutation: action.mutation, onSuccess: onDirectSuccess })
            }
            size="card"
            variant={variant}
          >
            {icon}
            {isPending ? t("saving") : label}
          </Button>
        );
      }
      case "form":
        return (
          <Button
            className="w-full"
            disabled={isBusy}
            key={command}
            onClick={() => onOpenForm(action.command)}
            size="card"
            variant={variant}
          >
            {icon}
            {label}
          </Button>
        );
      case "link":
        return (
          <Button asChild className="w-full" key={command} size="card" variant={variant}>
            <Link href={action.href}>
              {icon}
              {label}
            </Link>
          </Button>
        );
      default:
        return assertNever(action);
    }
  }

  return (
    <div className="flex flex-col gap-2 max-sm:gap-y-3">
      {plan.notice === null ? null : (
        <p className="text-sm text-muted-foreground" role="status">
          {t(`notices.${plan.notice}`)}
        </p>
      )}
      {plan.main.map((command, index) =>
        renderCommand({ command, variant: index === 0 ? "default" : "secondary" }),
      )}
      {plan.separate.length === 0 ? null : (
        <>
          {plan.main.length === 0 ? null : <Separator className="my-1" />}
          {plan.separate.map((command) => renderCommand({ command, variant: "ghost" }))}
        </>
      )}
    </div>
  );
}

function commandAction({
  book,
  command,
}: {
  book: BookView;
  command: OwnershipCommand;
}): CommandAction {
  switch (command) {
    case "editBook":
      return { href: `/books/${book.id}/edit`, kind: "link" };
    case "loanBorrowed":
    case "loanLent":
    case "markBought":
    case "removeFromWishlist":
    case "removeOwned":
    case "startDelivery":
    case "wantToBuy":
      return { command, kind: "form" };
    case "manageLoan":
      return {
        href:
          book.ownershipStatus === "lent_to_someone"
            ? LOAN_PAGES.lent_to_someone.href
            : LOAN_PAGES.borrowed_from_someone.href,
        kind: "link",
      };
    case "markOwned":
      return { kind: "direct", mutation: "markOwned" };
    case "openOrder":
      return { href: "/delivery/in-transit", kind: "link" };
    case "returnBorrowed":
    case "returnLent":
      return { kind: "direct", mutation: "returnLoan" };
    default:
      return assertNever(command);
  }
}
