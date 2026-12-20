import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";

import { useState } from "react";
import { expect, waitFor, within } from "storybook/test";

import messages from "@/messages/uk.json";

import { type ConfirmationPhase, DestructiveConfirmation } from "./destructive-confirmation";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";

const STORY = {
  copy: {
    blockedDescription:
      "«Вогонь і кров» зараз перебуває в активній позиці. Спочатку завершіть позику.",
    blockedTitle: "Неможливо видалити книгу",
    characterConfirm: "Видалити персонажа повністю",
    characterDescription: "Ця дія стосується всіх доступних книжкових контекстів персонажа.",
    characterTitle: "Видалити персонажа «Аластор Муді» повністю?",
    factConfirm: "Видалити факт",
    factDescription:
      "Факт «Походження персонажа» буде видалено назавжди. Цю дію не можна буде скасувати.",
    factTitle: "Видалити факт?",
    knownError: "Не вдалося видалити персонажа: його вже змінено в іншій вкладці.",
    reopen: "Відкрити діалог",
    resolver: "До позики",
    strategyConfirm: "Видалити подію",
    strategyDescription: "Оберіть, що зробити з пов’язаними записами хронології.",
    strategyTitle: "Видалити подію «Битва за Блеквотер»?",
  },
  delayMs: 1200,
  viewports: {
    phone390: {
      name: "Phone 390",
      styles: { height: "844px", width: "390px" },
      type: "mobile",
    },
  },
} as const;

type DemoProps = {
  children?: ReactNode;
  confirmLabel: string;
  description: string;
  initialKind?: ConfirmationPhase["kind"];
  outcome?: Outcome;
  size?: "impact" | "simple";
  title: string;
};

type Outcome = "error" | "success" | "unknown";

function CharacterImpact() {
  return (
    <>
      <div className="flex flex-col gap-2 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Стануть недоступними
        </span>
        <ul className="flex flex-col divide-y divide-border text-foreground">
          <li className="flex justify-between gap-3 py-1.5">
            <span>Появи в книгах</span>
            <span className="font-medium">2</span>
          </li>
          <li className="flex justify-between gap-3 py-1.5">
            <span>Ролі</span>
            <span className="font-medium">2</span>
          </li>
          <li className="flex justify-between gap-3 py-1.5">
            <span>Імена</span>
            <span className="font-medium">1</span>
          </li>
        </ul>
      </div>
      <p className="rounded-lg bg-secondary/50 px-3 py-2.5 text-sm text-muted-foreground">
        Персонажа можна відновити з кошика. Після остаточного видалення його дані буде втрачено;
        нотатки, з яких знято прив’язку, залишаться.
      </p>
    </>
  );
}

function ConfirmationDemo({
  children,
  confirmLabel,
  description,
  initialKind = "ready",
  outcome = "success",
  size = "simple",
  title,
}: DemoProps) {
  const [open, setOpen] = useState(true);
  const [kind, setKind] = useState<ConfirmationPhase["kind"]>(initialKind);

  function retryPreview() {
    setKind("preview-loading");
    void wait(STORY.delayMs).then(() => setKind("ready"));
  }

  async function confirm() {
    await wait(STORY.delayMs);
    if (outcome === "error") {
      setKind("error");
      return;
    }
    if (outcome === "unknown") {
      setKind("reconciling");
      return;
    }
    setOpen(false);
  }

  const phase = phaseFor({ kind, onClose: () => setOpen(false), onRetryPreview: retryPreview });

  return (
    <>
      <Button
        onClick={() => {
          setKind(initialKind);
          setOpen(true);
        }}
        variant="outline"
      >
        {STORY.copy.reopen}
      </Button>
      <DestructiveConfirmation
        confirmLabel={confirmLabel}
        description={description}
        onConfirm={confirm}
        onOpenChange={setOpen}
        open={open}
        pendingLabel={messages.common.pending.deleting}
        phase={phase}
        size={size}
        title={title}
      >
        {children}
      </DestructiveConfirmation>
    </>
  );
}

function LoanBlocker() {
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Причина обмеження
      </span>
      <p className="flex flex-wrap justify-between gap-2 text-foreground">
        <span>Активна позика</span>
        <span className="font-medium">Позичено іншій людині</span>
      </p>
    </div>
  );
}

function phaseFor({
  kind,
  onClose,
  onRetryPreview,
}: {
  kind: ConfirmationPhase["kind"];
  onClose: () => void;
  onRetryPreview: () => void;
}): ConfirmationPhase {
  switch (kind) {
    case "blocked":
      return { kind, resolver: { label: STORY.copy.resolver, onSelect: onClose } };
    case "error":
      return { kind, message: STORY.copy.knownError };
    case "preview-error":
      return { kind, onRetryPreview };
    default:
      return { kind };
  }
}

function StrategyDemo() {
  const [strategy, setStrategy] = useState("");
  const [open, setOpen] = useState(true);

  return (
    <>
      <Button onClick={() => setOpen(true)} variant="outline">
        {STORY.copy.reopen}
      </Button>
      <DestructiveConfirmation
        canConfirm={strategy !== ""}
        confirmLabel={STORY.copy.strategyConfirm}
        description={STORY.copy.strategyDescription}
        onConfirm={async () => {
          await wait(STORY.delayMs);
          setOpen(false);
        }}
        onOpenChange={setOpen}
        open={open}
        pendingLabel={messages.common.pending.deleting}
        size="impact"
        title={STORY.copy.strategyTitle}
      >
        <RadioGroup className="gap-2" onValueChange={setStrategy} value={strategy}>
          <Label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3 py-2">
            <RadioGroupItem value="event-only" />
            Видалити лише подію, а пов’язані записи залишити
          </Label>
          <Label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3 py-2">
            <RadioGroupItem value="detach" />
            Від’єднати записи й перенести їх до попередньої події
          </Label>
        </RadioGroup>
      </DestructiveConfirmation>
    </>
  );
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const meta = {
  component: ConfirmationDemo,
  parameters: {
    viewport: { options: STORY.viewports },
  },
  tags: ["ai-generated"],
  title: "Components/DestructiveConfirmation",
} satisfies Meta<typeof ConfirmationDemo>;

export default meta;

type Story = StoryObj<typeof meta>;

const SIMPLE = {
  confirmLabel: STORY.copy.factConfirm,
  description: STORY.copy.factDescription,
  title: STORY.copy.factTitle,
} as const;

const IMPACT = {
  children: <CharacterImpact />,
  confirmLabel: STORY.copy.characterConfirm,
  description: STORY.copy.characterDescription,
  size: "impact",
  title: STORY.copy.characterTitle,
} as const;

const MOBILE = { viewport: { isRotated: false, value: "phone390" } } as const;

export const SimplePattern: Story = {
  args: SIMPLE,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() =>
      expect(body.getByRole("button", { name: messages.common.confirmation.cancel })).toHaveFocus(),
    );
  },
};

export const ImpactPattern: Story = { args: IMPACT };

export const ImpactPatternMobile: Story = { args: IMPACT, globals: MOBILE };

export const BlockedPattern: Story = {
  args: {
    children: <LoanBlocker />,
    confirmLabel: messages.common.close,
    description: STORY.copy.blockedDescription,
    initialKind: "blocked",
    title: STORY.copy.blockedTitle,
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("alertdialog");
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: messages.common.close })).toHaveFocus(),
    );
    await expect(within(dialog).getAllByRole("button")).toHaveLength(2);
  },
};

export const BlockedPatternMobile: Story = {
  ...BlockedPattern,
  globals: MOBILE,
  play: undefined,
};

export const StrategyPattern: Story = {
  args: SIMPLE,
  render: () => <StrategyDemo />,
};

export const PreviewLoading: Story = {
  args: { ...IMPACT, children: null, initialKind: "preview-loading" },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await body.findByRole("button", { name: STORY.copy.characterConfirm }),
    ).toBeDisabled();
  },
};

export const PreviewError: Story = {
  args: { ...IMPACT, children: null, initialKind: "preview-error" },
  globals: MOBILE,
};

export const Pending: Story = {
  args: { ...IMPACT, initialKind: "pending" },
  globals: MOBILE,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await body.findByRole("button", { name: messages.common.confirmation.cancel }),
    ).toBeDisabled();
    await expect(
      body.getByRole("button", { name: messages.common.pending.deleting }),
    ).toBeDisabled();
  },
};

export const KnownRejectionStaysOpen: Story = {
  args: { ...IMPACT, outcome: "error" },
};

export const UnknownOutcomeReconciling: Story = {
  args: { ...IMPACT, outcome: "unknown" },
};

export const Reconciling: Story = {
  args: { ...IMPACT, initialKind: "reconciling" },
};
