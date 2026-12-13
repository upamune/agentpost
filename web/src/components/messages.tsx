import { useEffect, useRef } from "react";
import { FileText, Paperclip, Reply } from "lucide-react";
import { KeyHint, ShortcutHint } from "./shortcut-hint";
import { MessageMenu, type MenuOptions } from "./message-menu";
import { Button } from "./ui/button";
import { Avatar, Flag, Status } from "./controls";
import { sender, subjectText, type Mail } from "@/mail/model";
import { shortAddress, timestamp, localPart } from "@/mail/format";
import { cn } from "@/lib/utils";

export function Row({
  item,
  menu,
  active,
  starHint,
  focus,
  star,
}: {
  item: Mail;
  menu: MenuOptions;
  active: boolean;
  starHint: boolean;
  focus: () => void;
  star: () => void;
}) {
  const { checked, open, select } = menu;
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (active && button.current) {
      if (!button.current.closest(".mail-row")?.contains(document.activeElement)) {
        button.current.focus({ preventScroll: true });
      }
      button.current.scrollIntoView?.({ block: "nearest" });
    }
  }, [active]);
  const subject = subjectText(item.subject);
  const preview = item.text?.trim().slice(0, 180);
  return (
    <MessageMenu options={menu}>
      <div
        onFocus={(event) => {
          if (event.target.matches(":focus-visible")) focus();
        }}
        className={cn(
          "mail-row",
          item.read ? "bg-[#f9fafe]" : "unread bg-white",
          checked && "selected",
          active && "focused",
        )}
      >
        {item.folder === "Drafts" ? (
          <FileText className="size-5 text-slate-500" />
        ) : (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={checked}
                aria-keyshortcuts="X"
                aria-label={"Select " + subject}
                onChange={select}
              />
            </label>
            <div className="flag">
              <Flag item={item} toggle={star} hint={starHint} />
            </div>
          </>
        )}
        <button
          ref={button}
          className="open"
          aria-keyshortcuts="Enter"
          onClick={open}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229)
              return;
            event.preventDefault();
            if (!event.repeat) open();
          }}
        >
          <Avatar item={item} />
          <bdi className="sender truncate font-medium" title={sender(item)}>
            {sender(item)}
          </bdi>
          <span className="summary truncate">
            <Status item={item} />
            <bdi className="subject">{subject}</bdi>
            {preview && <bdi className="preview truncate text-slate-500">{preview}</bdi>}
          </span>
          <span className="clip w-4 text-slate-500">
            {item.files.length > 0 && <Paperclip className="size-4" />}
          </span>
          <span
            className="mailbox-name text-right text-xs whitespace-nowrap text-slate-500"
            title={item.box.address}
          >
            <span className="min-[1101px]:hidden">{shortAddress(item.box.address, 10)}</span>
            <span className="max-[1101px]:hidden">{shortAddress(item.box.address, 22)}</span>
          </span>
          <time title={new Date(item.date).toLocaleString("en-US")}>{timestamp(item.date)}</time>
        </button>
      </div>
    </MessageMenu>
  );
}

interface ReaderProps {
  item: Mail;
  visible: Mail[];
  live: boolean;
  loading: boolean;
  error: Error | null;
  retry: () => void;
  star: () => void;
  menuFor: (item: Mail) => MenuOptions;
  reply: () => void;
  download: (index?: number) => void;
}
export function Reader({
  item,
  visible,
  live,
  loading,
  error,
  retry,
  star,
  menuFor,
  reply,
  download,
}: ReaderProps) {
  const outbound = item.folder === "Outbox";
  const reader = useRef<HTMLElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (reader.current) reader.current.scrollTop = 0;
    selected.current?.scrollIntoView?.({ block: "nearest" });
  }, [item.id]);
  return (
    <div className="reading min-h-0 flex-1">
      <nav
        aria-label="Messages on this page"
        className="siblings hidden overflow-auto overscroll-contain border-r bg-slate-50 p-2"
      >
        {visible.map((sibling) => {
          const menu = menuFor(sibling);
          return (
            <MessageMenu key={sibling.id} options={menu}>
              <button
                ref={sibling.id === item.id ? selected : null}
                onClick={menu.open}
                aria-current={item.id === sibling.id ? "true" : undefined}
                className="mb-1 flex w-full flex-col gap-1 rounded-[10px] px-3 py-3 text-left text-[13px] hover:bg-slate-100 aria-current:bg-blue-100 aria-current:text-blue-700"
              >
                <bdi className="w-full truncate text-sm font-semibold">{sender(sibling)}</bdi>
                <bdi className="w-full truncate">{subjectText(sibling.subject)}</bdi>
                <bdi
                  className="w-full text-xs wrap-anywhere text-slate-600"
                  title={sibling.box.address}
                >
                  {localPart(sibling.box.address)}
                </bdi>
              </button>
            </MessageMenu>
          );
        })}
      </nav>
      <article
        className="min-w-0 overflow-auto overscroll-contain p-4 wrap-anywhere sm:p-6 lg:p-8"
        ref={reader}
      >
        <div className="mx-auto max-w-4xl">
          <div className="flex items-start justify-between gap-2">
            <h1
              dir="auto"
              className="text-xl leading-snug font-semibold tracking-tight lg:text-2xl"
            >
              {subjectText(item.subject)}
            </h1>
            <Flag item={item} toggle={star} />
          </div>
          <div className="my-5 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 text-[13px] text-slate-500">
            <Avatar item={item} />
            <div>
              <bdi className="text-sm font-semibold text-slate-900">
                {outbound ? item.from : sender(item)}
              </bdi>
              {!outbound && item.name && item.from && <span> &lt;{item.from}&gt;</span>}
              <div>to {item.to || item.box.address}</div>
            </div>
            <time className="col-start-2 text-xs">
              {new Date(item.date).toLocaleString("en-US")}
            </time>
          </div>
          {loading ? (
            <p role="status">Loading message…</p>
          ) : error ? (
            <div role="alert">
              {error.message}{" "}
              <Button variant="outline" onClick={retry}>
                Try again
              </Button>
            </div>
          ) : (
            <>
              <Status item={item} />
              {outbound && (
                <p className="mt-2 text-xs text-slate-500">Idempotency key · {item.key}</p>
              )}
              {item.status === "unknown" && (
                <p className="my-3 text-amber-900">
                  Check the provider records before retrying. This message may already have been
                  accepted.
                </p>
              )}
              <div className="my-6 text-[15px] leading-relaxed whitespace-pre-wrap" dir="auto">
                {item.status === "failed" && !outbound
                  ? "Message parsing failed."
                  : (item.text ?? "Message is still being processed.")}
              </div>
              {item.files.map((file) => (
                <Button
                  key={file.index}
                  variant="outline"
                  className="mr-2 mb-2 h-auto min-h-11 max-w-full text-left whitespace-normal"
                  onClick={() => download(file.index)}
                >
                  <Paperclip />
                  {file.filename || "Attachment"}
                </Button>
              ))}
              {!outbound && (
                <footer className="mt-6 flex flex-wrap gap-3">
                  <ShortcutHint id="reply" label="Reply">
                    <Button
                      variant="outline"
                      className="h-11 px-4"
                      onClick={reply}
                      disabled={item.status !== "ready" || !(item.replyTo || item.from)}
                    >
                      <Reply />
                      Reply
                      <KeyHint id="reply" />
                    </Button>
                  </ShortcutHint>
                  {live && (
                    <Button variant="ghost" className="h-11" onClick={() => download()}>
                      Download original
                    </Button>
                  )}
                </footer>
              )}
            </>
          )}
        </div>
      </article>
    </div>
  );
}
