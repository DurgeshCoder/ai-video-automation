import { Button as ShadcnButton } from "./components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./components/ui/dialog";
import React from "react";
import {
  LoaderCircle,
  Film,
  Network,
  Code2,
  AlignLeft,
  CircleHelp,
  Columns2,
  ListChecks,
  AlertTriangle,
} from "lucide-react";

export function Button({
  children,
  secondary = false,
  destructive = false,
  busy = false,
  size = "default",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  secondary?: boolean;
  destructive?: boolean;
  busy?: boolean;
  size?: React.ComponentProps<typeof ShadcnButton>["size"];
}) {
  return (
    <ShadcnButton
      variant={destructive ? "destructive" : secondary ? "outline" : "default"}
      size={size}
      {...props}
      disabled={props.disabled || busy}
      className={props.className}
    >
      {busy ? <LoaderCircle size={15} className="animate-spin" /> : null}
      {children}
    </ShadcnButton>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Badge({ status }: { status: string }) {
  const label: Record<string, string> = {
    completed: "Ready to review",
    awaiting_script_approval: "Script review",
    awaiting_audio_approval: "Needs approval",
    running: "In production",
    queued: "Queued",
    failed: "Failed",
  };
  return (
    <span className={`status-badge status-badge-${status}`}>
      <i />
      {label[status] ?? status}
    </span>
  );
}

export function Modal({
  title,
  subtitle,
  children,
  close,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className={`studio-dialog ${wide ? "sm:max-w-4xl" : "sm:max-w-2xl"} max-h-[90dvh] overflow-y-auto p-0 gap-0`}
      >
        <DialogHeader className="px-6 py-5 border-b text-left pr-12 bg-white">
          <DialogTitle className="text-lg font-semibold tracking-tight text-zinc-950">
            {title}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-zinc-500">
            {subtitle ?? "Review and manage this item in your studio."}
          </DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmModal({
  title,
  description,
  confirmLabel = "Confirm",
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
    >
      <DialogContent className="studio-dialog sm:max-w-md p-6 gap-4">
        <DialogHeader className="text-left">
          <div className="flex items-center gap-3">
            {destructive && (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <AlertTriangle size={18} />
              </div>
            )}
            <div>
              <DialogTitle className="text-base font-semibold text-zinc-950">
                {title}
              </DialogTitle>
              <DialogDescription className="text-[13px] text-zinc-500 mt-1">
                {description}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="flex justify-end gap-2 pt-2">
          <Button secondary type="button" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            destructive={destructive}
            busy={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const ART_ICONS = {
  code: Code2,
  title: Film,
  hero: Film,
  text: AlignLeft,
  quiz: CircleHelp,
  comparison: Columns2,
  features: ListChecks,
  diagram: Network,
} as const;

export function Art({
  kind = "diagram",
  compact = false,
}: {
  kind?: string;
  compact?: boolean;
}) {
  const Icon = ART_ICONS[kind as keyof typeof ART_ICONS] ?? ART_ICONS.diagram;
  return (
    <div className={`video-art ${compact ? "compact" : ""}`} aria-hidden="true">
      <div className="art-grid" />
      <div className="art-orbit orbit-one" />
      <div className="art-orbit orbit-two" />
      <div className="art-center">
        <Icon size={compact ? 18 : 30} strokeWidth={1.6} />
      </div>
      <span className="art-node node-one" />
      <span className="art-node node-two" />
      <span className="art-node node-three" />
    </div>
  );
}

export function Empty({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="flex size-12 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500">
        <Film size={22} strokeWidth={1.5} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {children ? <div className="mt-2">{children}</div> : null}
    </div>
  );
}

export const date = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
