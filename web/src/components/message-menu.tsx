import { Fragment, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { ContextMenu } from "@base-ui/react/context-menu";
import { BookOpen, CheckSquare, Pencil, Reply, Square, type LucideIcon } from "lucide-react";
import { number, type Flags, type Mail } from "@/mail/model";
import { ariaKeys, matchShortcut, type Shortcut } from "@/mail/shortcuts";
import { KeyHint } from "./shortcut-hint";
import { messageActions } from "./message-actions";

export interface MenuOptions {
  items: Mail[];
  open: () => void;
  reply?: () => void;
  select?: () => void;
  checked: boolean;
  change: (patch: Partial<Flags>) => void;
}

interface Entry {
  icon: LucideIcon;
  label: string;
  run: () => void;
}

export function MessageMenu({
  options,
  children,
}: {
  options: MenuOptions;
  children: ReactElement;
}) {
  const [shown, setShown] = useState(false);
  return (
    <ContextMenu.Root open={shown} onOpenChange={setShown}>
      <ContextMenu.Trigger render={children} />
      {shown && <MenuContent {...options} close={() => setShown(false)} />}
    </ContextMenu.Root>
  );
}

function MenuContent({
  items,
  open,
  reply,
  select,
  checked,
  change,
  close,
}: MenuOptions & { close: () => void }) {
  const single = items.length === 1;
  const draft = items[0].folder === "Drafts";
  const actions = messageActions(items, items[0].folder, change);
  const entries: Partial<Record<Shortcut, Entry | undefined>> = {
    open: single
      ? { label: draft ? "Edit draft" : "Open message", icon: draft ? Pencil : BookOpen, run: open }
      : undefined,
    reply: single && reply ? { label: "Reply", icon: Reply, run: reply } : undefined,
    read: actions.read,
    star: actions.star,
    archive: actions.archive,
    select:
      single && select
        ? {
            label: checked ? "Deselect" : "Select",
            icon: checked ? CheckSquare : Square,
            run: select,
          }
        : undefined,
    trash: actions.trash,
  };
  const popup = useRef<HTMLDivElement>(null);
  // The previous row can still have focus while Base UI positions the popup.
  useLayoutEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      const id = matchShortcut(event);
      if (!id || (id === "open" && popup.current?.querySelector("[data-highlighted]"))) return;
      const entry = entries[id];
      if (!entry) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      close();
      entry.run();
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [entries, close]);
  return (
    <ContextMenu.Portal>
      <ContextMenu.Positioner
        className="z-[70]"
        side="right"
        align="start"
        sideOffset={2}
        collisionPadding={8}
      >
        <ContextMenu.Popup aria-label="Message actions" className="message-menu" ref={popup}>
          {!single && (
            <div className="px-2 py-1.5 text-xs text-slate-500">
              {number(items.length)} messages selected
            </div>
          )}
          {(Object.keys(entries) as Shortcut[]).map((id) => {
            const entry = entries[id];
            if (!entry) return null;
            return (
              <Fragment key={id}>
                {id === "trash" && (
                  <ContextMenu.Separator className="mx-0.5 my-1 h-px bg-slate-200" />
                )}
                <ContextMenu.Item
                  label={entry.label}
                  aria-keyshortcuts={ariaKeys(id)}
                  onClick={entry.run}
                  className="flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 outline-none select-none data-highlighted:bg-slate-100"
                >
                  <entry.icon className="size-4 shrink-0 text-slate-500" />
                  <span className="min-w-0 wrap-anywhere">{entry.label}</span>
                  <KeyHint id={id} />
                </ContextMenu.Item>
              </Fragment>
            );
          })}
        </ContextMenu.Popup>
      </ContextMenu.Positioner>
    </ContextMenu.Portal>
  );
}
