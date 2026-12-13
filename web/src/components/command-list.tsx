import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { folders, type Folder } from "@/mail/model";
import { keyText, shortcutIds, shortcuts, type Actions, type Shortcut } from "@/mail/shortcuts";
import { KeyHint } from "./shortcut-hint";

interface Entry {
  id: string;
  shortcut?: Shortcut;
  label: string;
  run?: () => void;
}

interface Props {
  help: boolean;
  actions: Actions;
  go: (folder: Folder) => void;
  close: () => void;
}

export function CommandList({ help, actions, go, close }: Props) {
  const [term, setTerm] = useState("");
  const [index, setIndex] = useState(0);
  const listId = useId();
  const active = useRef<HTMLDivElement>(null);
  const entries: Entry[] = shortcutIds
    .filter((id) => help || (id !== "commands" && id !== "escape" && actions[id]))
    .map((id) => ({
      id,
      shortcut: id,
      label: shortcuts[id][0],
      run: actions[id],
    }));
  if (!help)
    for (const folder of folders)
      entries.push({ id: folder, label: "Go to " + folder, run: () => go(folder) });
  const matches = entries.filter(({ label, shortcut }) =>
    [label, shortcut, shortcut && keyText(shortcut, true)].some((value) =>
      value?.toLowerCase().includes(term.trim().toLowerCase()),
    ),
  );
  const current = matches[index];
  useEffect(() => {
    active.current?.scrollIntoView?.({ block: "nearest" });
  }, [index, term]);

  function choose(entry: Entry) {
    if (help || !entry.run) return;
    close();
    entry.run();
  }
  return (
    <>
      <div className="flex items-center gap-2 border-b pb-3 text-slate-500">
        <Search className="size-4 shrink-0" />
        <input
          data-command-search=""
          role={help ? "searchbox" : "combobox"}
          aria-expanded={help ? undefined : true}
          aria-controls={listId}
          aria-activedescendant={!help && current ? listId + "-" + current.id : undefined}
          aria-label={help ? "Search shortcuts" : "Search commands"}
          placeholder={help ? "Find a shortcut…" : "Find an action or folder…"}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 text-base text-slate-900 outline-none sm:text-sm"
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (
              (event.metaKey || event.ctrlKey) &&
              ["k", "?", "/"].includes(event.key.toLowerCase())
            ) {
              event.preventDefault();
              close();
              return;
            }
            if (!matches.length) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setIndex(
                (n) => (n + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length,
              );
            } else if (event.key === "Enter" && current && !help) {
              event.preventDefault();
              if (!event.repeat) choose(current);
            }
          }}
        />
      </div>
      <div
        id={listId}
        role={help ? "list" : "listbox"}
        aria-label={help ? "Shortcuts" : "Commands"}
        className="-mx-[8px] min-h-0 overflow-y-auto overscroll-contain"
      >
        {matches.map((entry, i) => (
          <div
            key={entry.id}
            id={listId + "-" + entry.id}
            ref={i === index ? active : null}
            role={help ? "listitem" : "option"}
            aria-selected={!help ? i === index : undefined}
            className="command-row"
            onPointerMove={(event) => {
              if (!help && event.pointerType === "mouse") setIndex(i);
            }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(entry)}
          >
            <span>{entry.label}</span>
            {entry.shortcut && (
              <>
                <KeyHint id={entry.shortcut} all={help} />
                <span className="sr-only">{keyText(entry.shortcut, true)}</span>
              </>
            )}
          </div>
        ))}
        {!matches.length && (
          <p role="status" className="p-6 text-center">
            {help ? "No matching shortcuts" : "No matching commands"}
          </p>
        )}
      </div>
      <div className="command-guide border-t pt-3 text-xs text-slate-500">
        {help
          ? "Use shortcuts outside text fields. Press Esc to close."
          : "↑ ↓ Navigate · Enter Run · Esc Close"}
      </div>
    </>
  );
}
