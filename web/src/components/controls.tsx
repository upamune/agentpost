import { ChevronLeft, ChevronRight, Star, type LucideIcon } from "lucide-react";
import { Button } from "./ui/button";
import { initials } from "@/mail/format";
import { marks } from "@/mail/marks";
import { number, sender, type Mail } from "@/mail/model";
import { ShortcutHint } from "./shortcut-hint";
import type { Shortcut } from "@/mail/shortcuts";
import { cn } from "@/lib/utils";

export function Tool({
  icon: Icon,
  label,
  shortcut,
  onClick,
  disabled,
  className,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: Shortcut;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const button = (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className={cn("size-9 text-slate-600 max-[1001px]:h-11", className)}
      disabled={disabled}
      title={shortcut ? undefined : label}
      aria-label={label}
      onClick={onClick}
    >
      <Icon className="size-[19px]" />
    </Button>
  );
  return shortcut ? (
    <ShortcutHint id={shortcut} label={label}>
      {button}
    </ShortcutHint>
  ) : (
    button
  );
}
export function Flag({
  item,
  toggle,
  hint = true,
}: {
  item: Mail;
  toggle: () => void;
  hint?: boolean;
}) {
  const label = item.star ? "Unstar message" : "Star message";
  const button = (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      aria-pressed={!!item.star}
      aria-label={label}
      onClick={toggle}
      className="size-8 max-[1001px]:size-11"
    >
      <Star
        className={cn(
          "size-[18px]",
          item.star ? "fill-amber-400 text-amber-400" : "text-slate-400",
        )}
      />
    </Button>
  );
  return (
    <ShortcutHint id="star" enabled={hint} label={label}>
      {button}
    </ShortcutHint>
  );
}
export function Avatar({ item }: { item: Mail }) {
  const name = sender(item);
  const brand =
    item.sample && Object.hasOwn(marks, name) ? (name as keyof typeof marks) : undefined;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "avatar grid size-[33px] shrink-0 place-items-center rounded-full text-[12px] font-semibold whitespace-nowrap",
        brand ?? "tint",
      )}
      data-color={name.charCodeAt(0) % 6}
    >
      {brand ? marks[brand] : initials(name)}
    </span>
  );
}
export function Pager({
  first,
  last,
  total,
  step,
  reading,
}: {
  first: number;
  last: number;
  total: number;
  step: (delta: number) => void;
  reading: boolean;
}) {
  return (
    <div className="pager ml-auto flex shrink-0 items-center whitespace-nowrap text-[13px] text-slate-500 tabular-nums max-sm:text-[11px]">
      <span className="mr-2 max-sm:mr-0">
        {number(total ? first + 1 : 0)}
        {total && first + 1 !== last ? "–" + number(last) : ""} of {number(total)}
      </span>
      <Tool
        icon={ChevronLeft}
        label="Previous"
        shortcut={reading ? "previous" : undefined}
        disabled={!first}
        onClick={() => step(-1)}
      />
      <Tool
        icon={ChevronRight}
        label="Next"
        shortcut={reading ? "next" : undefined}
        disabled={last >= total}
        onClick={() => step(1)}
      />
    </div>
  );
}
export function Status({ item }: { item: Mail }) {
  if (!item.status || item.status === "ready" || item.status === "draft") return null;
  return (
    <span
      className={cn(
        "mail-status text-xs font-medium capitalize",
        ["failed", "unknown"].includes(item.status) ? "text-amber-800" : "text-slate-600",
      )}
    >
      {item.status}
    </span>
  );
}
