import { Tooltip } from "@base-ui/react/tooltip";
import type { ReactElement } from "react";
import { ariaKeys, keyText, shortcuts, type Shortcut } from "@/mail/shortcuts";

export function KeyHint({ id, all = false }: { id: Shortcut; all?: boolean }) {
  return <kbd aria-hidden="true">{keyText(id, all)}</kbd>;
}

export function ShortcutHint({
  id,
  label = shortcuts[id][0],
  enabled = true,
  children,
}: {
  id: Shortcut;
  label?: string;
  enabled?: boolean;
  children: ReactElement;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={children}
        aria-keyshortcuts={enabled ? ariaKeys(id) : undefined}
        delay={350}
      />
      <Tooltip.Portal>
        <Tooltip.Positioner sideOffset={6} className="z-[60]">
          <Tooltip.Popup className="flex items-center gap-4 rounded-md bg-slate-900 px-3 py-2 text-xs text-white shadow-md">
            {label}
            {enabled && <KeyHint id={id} />}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
