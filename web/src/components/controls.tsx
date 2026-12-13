import { ChevronLeft, ChevronRight, Star, type LucideIcon } from "lucide-react";
import { Button } from "./ui/button";
import { initials } from "@/mail/format";
import { marks } from "@/mail/marks";
import { number, sender, type Mail } from "@/mail/model";
import { cn } from "@/lib/utils";

export function Tool({
  icon: Icon,
  label,
  onClick,
  disabled,
  className,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className={cn("size-9 text-slate-600 max-[1001px]:h-11", className)}
      disabled={disabled}
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      <Icon className="size-[19px]" />
    </Button>
  );
}
export function Flag({ item, toggle }: { item: Mail; toggle: () => void }) {
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      aria-pressed={!!item.star}
      aria-label={item.star ? "Unstar message" : "Star message"}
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
}: {
  first: number;
  last: number;
  total: number;
  step: (delta: number) => void;
}) {
  return (
    <div className="pager ml-auto flex shrink-0 items-center whitespace-nowrap text-[13px] text-slate-500 tabular-nums max-sm:text-[11px]">
      <span className="mr-2 max-sm:mr-0">
        {number(total ? first + 1 : 0)}
        {total && first + 1 !== last ? "–" + number(last) : ""} of {number(total)}
      </span>
      <Tool icon={ChevronLeft} label="Previous" disabled={!first} onClick={() => step(-1)} />
      <Tool icon={ChevronRight} label="Next" disabled={last >= total} onClick={() => step(1)} />
    </div>
  );
}
export function Status({ item }: { item: Mail }) {
  if (!item.status || item.status === "ready" || item.status === "draft") return null;
  return (
    <span
      className={cn(
        "mr-2 inline-block rounded-md px-2 text-xs leading-5 font-medium",
        ["failed", "unknown"].includes(item.status)
          ? "bg-amber-50 text-amber-900"
          : "bg-slate-100 text-slate-600",
      )}
    >
      {item.status}
    </span>
  );
}
