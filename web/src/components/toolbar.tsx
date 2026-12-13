import {
  Archive,
  ArrowLeft,
  EllipsisVertical,
  MailOpen,
  Mail as Envelope,
  RefreshCw,
  Trash2,
  Undo2,
} from "lucide-react";
import { Pager, Tool } from "./controls";
import { number, type Flags, type Folder, type Mail } from "@/mail/model";

interface Props {
  title: string;
  folder: Folder;
  current?: Mail;
  targets: Mail[];
  actionable: Mail[];
  visible: Mail[];
  unread: boolean;
  start: number;
  total: number;
  unreadCount: number;
  step: (delta: number) => void;
  back: () => void;
  selectAll: () => void;
  refresh: () => void;
  change: (patch: Partial<Flags>) => void;
  more: () => void;
  setUnread: (value: boolean) => void;
}
export function Toolbar({
  title,
  folder,
  current,
  targets,
  actionable,
  visible,
  unread,
  start,
  total,
  unreadCount,
  step,
  back,
  selectAll,
  refresh,
  change,
  more,
  setUnread,
}: Props) {
  const restore = actionable.length
    ? actionable.every((item) => item.folder === "Archive" || item.folder === "Trash")
    : folder === "Archive" || folder === "Trash";
  const read = actionable.some((item) => !item.read);
  const empty = targets.length === 0;
  const actions = folder !== "Outbox" && !actionable.some((item) => item.folder === "Outbox");
  const pager = (
    <Pager
      reading={!!current}
      first={start}
      last={current ? start + 1 : start + visible.length}
      total={total}
      step={step}
    />
  );
  return (
    <div className="border-b px-5 max-sm:px-2.5">
      {!current && (
        <div className="flex min-h-12 flex-wrap items-center gap-3 pt-4 pb-1 max-sm:gap-1.5 max-sm:py-0">
          <h1
            title={title}
            className={
              title === folder
                ? "text-[23px] font-semibold tracking-tight max-sm:text-xl"
                : "min-w-0 py-1 text-lg leading-tight font-semibold wrap-anywhere max-sm:text-base"
            }
          >
            {title}
          </h1>
          {unreadCount > 0 && (
            <span className="shrink-0 text-base text-slate-500 tabular-nums max-sm:text-sm">
              ({number(unreadCount)}
              <span className="sr-only"> unread</span>)
            </span>
          )}
          {pager}
        </div>
      )}
      {folder !== "Drafts" && (
        <div className="tools flex min-h-[55px] items-center gap-1 max-sm:min-h-12 max-sm:gap-0">
          {current ? (
            <Tool icon={ArrowLeft} label="Back to list" shortcut="escape" onClick={back} />
          ) : (
            <>
              <label className="check">
                <input
                  aria-label="Select page"
                  aria-keyshortcuts="Meta+A Control+A"
                  type="checkbox"
                  checked={!empty && targets.length === visible.length}
                  disabled={!visible.length}
                  ref={(input) => {
                    if (input) input.indeterminate = !empty && targets.length < visible.length;
                  }}
                  onChange={selectAll}
                />
              </label>
              <Tool icon={RefreshCw} label="Refresh" shortcut="refresh" onClick={refresh} />
            </>
          )}
          {actions && (
            <div className={!actionable.length ? "actions max-[1001px]:hidden" : "actions"}>
              <i className="mx-2 h-5 w-px bg-slate-200 max-sm:hidden" />
              <Tool
                icon={restore ? Undo2 : Archive}
                shortcut="archive"
                label={restore ? "Move to inbox" : "Archive"}
                disabled={!actionable.length}
                onClick={() => change({ folder: restore ? "Inbox" : "Archive" })}
              />
              {(current?.folder ?? folder) !== "Trash" && (
                <Tool
                  icon={Trash2}
                  label="Move to trash"
                  shortcut="trash"
                  disabled={!actionable.length}
                  onClick={() => change({ folder: "Trash" })}
                />
              )}
              <Tool
                icon={read ? MailOpen : Envelope}
                shortcut="read"
                label={read ? "Mark as read" : "Mark as unread"}
                disabled={!actionable.length}
                onClick={() => change({ read })}
              />
            </div>
          )}
          <Tool icon={EllipsisVertical} label="More actions" onClick={more} />
          {current
            ? pager
            : folder !== "Outbox" && (
                <div
                  className={
                    "tabs ml-auto flex self-stretch " +
                    (actionable.length ? "max-[1001px]:hidden" : "")
                  }
                >
                  <button aria-pressed={!unread} onClick={() => setUnread(false)}>
                    All
                  </button>
                  <button aria-pressed={unread} onClick={() => setUnread(true)}>
                    Unread
                  </button>
                </div>
              )}
        </div>
      )}
    </div>
  );
}
