import {
  Archive,
  ChevronDown,
  FileText,
  Inbox,
  Keyboard,
  Menu,
  PenLine,
  Plus,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Star,
  Trash2,
} from "lucide-react";
import { useFocusTrap } from "@mantine/hooks";
import logo from "../../../assets/brand/svg/logo.svg";
import { folders, number, type Box, type Folder, type Mail } from "@/mail/model";
import { localPart } from "@/mail/format";
import { Button } from "./ui/button";
import { KeyHint, ShortcutHint } from "./shortcut-hint";
import { ariaKeys } from "@/mail/shortcuts";
import { Tool } from "./controls";
import type { Panel } from "./panels";
import { useMemo, type RefObject } from "react";

const icons = { Inbox, Starred: Star, Archive, Drafts: FileText, Outbox: Send, Trash: Trash2 };
interface HeaderProps {
  drawer: boolean;
  connected: boolean;
  boxes: Box[];
  show: (panel: Panel) => void;
  menu: () => void;
  enterList: () => void;
  search: RefObject<HTMLInputElement | null>;
  query: string;
  onSearch: (query: string) => void;
}
export function Header({
  drawer,
  connected,
  boxes,
  show,
  menu,
  search,
  enterList,
  query,
  onSearch,
}: HeaderProps) {
  return (
    <header className="topbar" inert={drawer}>
      <div className="brand flex items-center gap-2">
        <Tool icon={Menu} label="Toggle sidebar" onClick={menu} />
        <img className="w-[140px] max-sm:w-[112px]" src={logo} alt="agentpost" />
      </div>
      <div className="search flex h-11 min-w-0 items-center gap-3 rounded-[13px] border bg-white pr-1.5 pl-4 text-slate-500 focus-within:border-blue-400 focus-within:ring-3 focus-within:ring-blue-100">
        <Search className="size-5 shrink-0" />
        <input
          ref={search}
          type="search"
          aria-keyshortcuts={ariaKeys("search")}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "Escape" || event.key === "Enter" || event.key === "ArrowDown") {
              event.preventDefault();
              event.stopPropagation();
              if (event.key === "Escape") event.currentTarget.blur();
              else enterList();
            }
          }}
          aria-label="Search mail"
          placeholder="Search mail"
          autoComplete="off"
          className="min-w-0 flex-1 text-[15px] text-slate-900 outline-none"
          value={query}
          onChange={(event) => onSearch(event.target.value)}
        />
        <KeyHint id="search" />
        <Tool
          icon={SlidersHorizontal}
          label="Search filters"
          shortcut="filter"
          onClick={() => show("filter")}
        />
      </div>
      <div className="account ml-auto flex items-center gap-2 max-sm:gap-0">
        <ShortcutHint id="commands">
          <Button
            aria-label="Command menu"
            variant="ghost"
            className="h-11 gap-3 text-[13px] text-slate-600 max-[1101px]:hidden"
            onClick={() => show("commands")}
          >
            Commands
            <KeyHint id="commands" />
          </Button>
        </ShortcutHint>
        <Button
          variant="ghost"
          className="h-11 gap-2 px-2 text-[13px] text-slate-600"
          onClick={() => show("account")}
        >
          <span className="size-2 rounded-full bg-emerald-500" />
          {connected ? "Connected" : "Demo"}
          <ChevronDown />
        </Button>
        <Tool
          icon={Settings}
          label="Settings"
          shortcut="settings"
          onClick={() => show("settings")}
        />
        <button
          aria-label="Mail account"
          className="ml-1 grid size-9 place-items-center rounded-full bg-[#233456] text-[13px] font-semibold text-white max-[400px]:hidden"
          onClick={() => show("account")}
        >
          {connected ? boxes[0]?.address.charAt(0).toUpperCase() || "A" : "JD"}
        </button>
      </div>
    </header>
  );
}
interface SidebarProps {
  drawer: boolean;
  folder: Folder;
  address?: string;
  boxes: Box[];
  mail: Mail[];
  drafts: number;
  canCreate: boolean;
  show: (panel: Panel) => void;
  go: (folder: Folder, id?: string) => void;
  compose: () => void;
  more?: () => void;
  close: () => void;
}
export function Sidebar({
  drawer,
  folder,
  address,
  boxes,
  mail,
  drafts,
  canCreate,
  show,
  go,
  compose,
  more,
  close,
}: SidebarProps) {
  const trap = useFocusTrap(drawer);
  const unread = useMemo(() => {
    const byBox = new Map<string, number>();
    let total = 0;
    for (const item of mail) {
      if (item.folder !== "Inbox" || item.read) continue;
      total++;
      byBox.set(item.box.id, (byBox.get(item.box.id) ?? 0) + 1);
    }
    return { byBox, total };
  }, [mail]);
  return (
    <>
      <button className="backdrop" aria-label="Close sidebar" onClick={close} />
      <aside className="sidebar" ref={trap}>
        <ShortcutHint id="compose">
          <Button
            className="mx-1 mb-5 h-[46px] gap-3 rounded-xl text-[15px] font-semibold shadow-sm"
            disabled={!boxes.length}
            onClick={compose}
          >
            <PenLine className="size-[18px]" />
            Compose
            <KeyHint id="compose" />
          </Button>
        </ShortcutHint>
        <nav aria-label="Folders">
          {folders.map((name) => {
            const Icon = icons[name];
            const count = name === "Inbox" ? unread.total : name === "Drafts" ? drafts : 0;
            return (
              <button
                key={name}
                aria-current={name === folder ? "page" : undefined}
                onClick={() => go(name)}
              >
                <Icon className="size-[19px]" />
                {name}
                {count > 0 && <small>{number(count)}</small>}
              </button>
            );
          })}
        </nav>
        <div className="mx-2 mt-5 mb-1 flex min-h-14 items-center justify-between border-t pt-3 pl-2 text-[11px] font-semibold tracking-widest text-slate-500 uppercase">
          Addresses
          {canCreate && <Tool label="Create address" icon={Plus} onClick={() => show("add")} />}
        </div>
        <nav aria-label="Addresses">
          {boxes.map((box) => {
            const count = unread.byBox.get(box.id) ?? 0;
            return (
              <button
                key={box.id}
                aria-label={localPart(box.address)}
                title={box.address}
                aria-current={box.id === address ? "true" : undefined}
                onClick={() => go("Inbox", address === box.id ? undefined : box.id)}
              >
                <bdi className="min-w-0 py-2 leading-normal wrap-anywhere">
                  {localPart(box.address)}
                </bdi>
                {count > 0 && <small>{number(count)}</small>}
              </button>
            );
          })}
          {more && <button onClick={more}>Load more addresses</button>}
        </nav>
        <ShortcutHint id="shortcuts">
          <Button
            variant="ghost"
            className="mt-auto h-11 justify-start gap-2 px-2 text-[13px] text-slate-500"
            onClick={() => show("shortcuts")}
          >
            <Keyboard />
            Keyboard shortcuts
            <KeyHint id="shortcuts" />
          </Button>
        </ShortcutHint>
      </aside>
      {boxes.length > 0 && (
        <Button className="floating" aria-label="Compose message" onClick={compose}>
          <PenLine />
          Compose
        </Button>
      )}
    </>
  );
}
