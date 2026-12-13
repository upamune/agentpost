import { useEffect, useEffectEvent } from "react";

export const shortcuts = {
  commands: ["Command menu", "Mod+K"],
  shortcuts: ["Keyboard shortcuts", "?", "Mod+?"],
  search: ["Search mail", "/"],
  filter: ["Search filters", "F"],
  compose: ["Compose", "C"],
  refresh: ["Refresh", "Shift+R"],
  settings: ["Settings", "Mod+,"],
  next: ["Next message", "J", "ArrowDown"],
  previous: ["Previous message", "K", "ArrowUp"],
  open: ["Open message or draft", "Enter"],
  escape: ["Back or clear selection", "Escape"],
  select: ["Toggle selection", "X"],
  page: ["Select or clear page", "Mod+A"],
  star: ["Toggle star", "S"],
  read: ["Toggle read status", "U"],
  archive: ["Archive or move to inbox", "E"],
  trash: ["Move to trash", "Delete"],
  reply: ["Reply to open message", "R"],
} as const;

export type Shortcut = keyof typeof shortcuts;
export type Actions = Record<Shortcut, (() => void) | undefined>;
export const shortcutIds = Object.keys(shortcuts) as Shortcut[];
const mac = /Mac|iPhone|iPad/.test(navigator.platform);
const symbols: Record<string, string> = {
  ArrowDown: "↓",
  ArrowUp: "↑",
  Escape: "Esc",
  Mod: mac ? "⌘" : "Ctrl",
  Shift: mac ? "⇧" : "Shift",
};

export function keyText(id: Shortcut, all = false) {
  const keys = shortcuts[id].slice(1, all ? undefined : 2);
  return keys
    .map((key) =>
      key
        .split("+")
        .map((part) => symbols[part] ?? part)
        .join(mac ? "" : " + "),
    )
    .join("  /  ");
}

export function ariaKeys(id: Shortcut) {
  return shortcuts[id]
    .slice(1)
    .flatMap((key) => {
      const binding = key.replace("?", "Shift+/");
      return binding.startsWith("Mod+")
        ? ["Meta", "Control"].map((mod) => binding.replace("Mod", mod))
        : binding;
    })
    .join(" ");
}

export function matchShortcut(event: KeyboardEvent) {
  if (event.altKey || (event.ctrlKey && event.metaKey)) return;
  const mod = event.ctrlKey || event.metaKey;
  if (event.key === "?" || (event.key === "/" && (event.shiftKey || mod))) return "shortcuts";
  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
  const binding = (mod ? "Mod+" : "") + (event.shiftKey ? "Shift+" : "") + key;
  return shortcutIds.find((id) => shortcuts[id].slice(1).some((key) => key === binding));
}

export function useMailShortcuts(actions: Actions, blocked: boolean, drawer: boolean) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (blocked || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    if (document.querySelector("[role=menu]")) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (
        target.isContentEditable ||
        target.closest("textarea,select,input:not([type=checkbox]),[role=textbox],[role=dialog]")
      )
        return;
      // Row buttons handle Enter directly to suppress key repeats.
      if (event.key === "Enter" && target.closest("button,input,a")) return;
    }
    const id = matchShortcut(event);
    if (!id || !actions[id]) return;
    if (drawer && !["escape", "compose", "commands", "shortcuts", "search"].includes(id)) return;
    event.preventDefault();
    if (event.repeat && id !== "next" && id !== "previous") return;
    actions[id]();
  });
  useEffect(() => {
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}
