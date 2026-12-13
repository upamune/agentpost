import { useRef, useState } from "react";
import { useForm } from "@tanstack/react-form";
import { ChevronDown, Send, Trash2, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Tool } from "./controls";
import { MailError } from "@/mail/api";
import type { Draft } from "@/mail/model";
import type { Store } from "@/mail/use-mailbox";

interface Props {
  draft: Draft;
  store: Store;
  close: (notice: string, uncertainKey?: string) => void;
}
export function Editor({ draft, store, close }: Props) {
  const [error, setError] = useState("");
  const locked = useRef(false);
  const form = useForm({
    defaultValues: { box: draft.box.id, to: draft.to, subject: draft.subject, text: draft.text },
    onSubmit: async ({ value }) => {
      if (locked.current) return;
      const message = read(value);
      if (!message.text.trim()) {
        setError("Write a message before sending.");
        return;
      }
      if (message.to.split(",").some((address) => address.trim().length > 254)) {
        setError("Each address must be at most 254 characters.");
        return;
      }
      if (message.to.split(",").length > 50) {
        setError("Enter up to 50 recipients.");
        return;
      }
      locked.current = true;
      setError("");
      const key = crypto.randomUUID();
      try {
        const result = await store.send.mutateAsync({ draft: message, key });
        close(
          result.status === "demo"
            ? "Demo message added to Outbox"
            : "Outbox status: " + result.status,
        );
      } catch (cause) {
        if (
          cause instanceof MailError &&
          [400, 401, 403, 404, 409, 413, 415, 429].includes(cause.status)
        ) {
          setError(cause.message);
          locked.current = false;
          return;
        }
        // A lost response may still represent an accepted request. Never retry or reopen this draft.
        store.removeDraft(draft.id);
        close("", key);
      }
    },
  });
  function read(value: typeof form.state.values): Draft {
    const box = store.boxes.find((entry) => entry.id === value.box) ?? draft.box;
    return {
      ...draft,
      ...value,
      box,
      from: box.address,
      name: "To: " + (value.to || "(no recipient)"),
      date: Date.now(),
    };
  }
  function dismiss(discard = false) {
    if (locked.current) return;
    const value = read(form.state.values);
    if (!discard && (value.text || (!value.replyId && (value.to || value.subject)))) {
      store.save(value);
      close("Draft saved in this tab");
    } else {
      store.removeDraft(draft.id);
      close(discard ? "Draft discarded" : "");
    }
  }
  const pending = store.send.isPending;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) dismiss();
      }}
    >
      <DialogContent
        className="editor max-h-[96dvh] overflow-auto rounded-2xl bg-white p-5 sm:max-w-[610px]"
        showCloseButton={false}
        initialFocus={() =>
          document.querySelector<HTMLElement>(draft.replyId ? "textarea" : "input[name=to]")
        }
      >
        <form
          className="flex min-h-0 flex-col gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <header className="flex items-center justify-between bg-white">
            <DialogTitle>{draft.replyId ? "Reply" : "New message"}</DialogTitle>
            <Tool
              icon={X}
              label="Close and save draft"
              onClick={() => dismiss()}
              disabled={pending}
            />
          </header>
          <fieldset disabled={pending} className="flex min-w-0 flex-1 flex-col">
            <form.Field name="box">
              {(field) => (
                <label>
                  From
                  <span className="relative flex min-w-0 flex-1 items-center gap-2 rounded px-2.5 py-1.5 text-base text-foreground focus-within:ring-2 focus-within:ring-primary sm:text-sm">
                    <bdi aria-hidden="true" className="flex-1 wrap-anywhere">
                      {store.boxes.find((entry) => entry.id === field.state.value)?.address ??
                        draft.box.address}
                    </bdi>
                    {!draft.replyId && <ChevronDown className="size-4 shrink-0" />}
                    <select
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      aria-label="From"
                      name="from"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                      disabled={!!draft.replyId}
                    >
                      {store.boxes.map((box) => (
                        <option key={box.id} value={box.id}>
                          {box.address}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
              )}
            </form.Field>
            <form.Field name="to">
              {(field) => (
                <label>
                  To
                  <Input
                    autoFocus={!draft.replyId}
                    name="to"
                    type="email"
                    multiple
                    required
                    autoComplete="off"
                    readOnly={!!draft.replyId}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </label>
              )}
            </form.Field>
            <form.Field name="subject">
              {(field) => (
                <label>
                  Subject
                  <Input
                    name="subject"
                    readOnly={!!draft.replyId}
                    autoComplete="off"
                    maxLength={998}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </label>
              )}
            </form.Field>
            <form.Field name="text">
              {(field) => (
                <Textarea
                  name="text"
                  autoFocus={!!draft.replyId}
                  dir="auto"
                  aria-label="Message"
                  placeholder="Write a message…"
                  required
                  maxLength={200000}
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              )}
            </form.Field>
          </fieldset>
          <p
            role={error ? "alert" : "status"}
            className={error ? "text-sm text-red-700" : "py-2 text-xs text-slate-500"}
          >
            {error ||
              (pending
                ? "Submitting…"
                : store.api
                  ? "Sending queues a request. Check Outbox for its status."
                  : "Demo mode · Messages stay in this tab.")}
          </p>
          <footer className="sticky bottom-0 flex flex-wrap items-center gap-1 border-t bg-white pt-3">
            <Button type="submit" className="h-11 gap-2 px-5" disabled={pending}>
              <Send />
              Send
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              onClick={() => dismiss()}
              disabled={pending}
            >
              Save draft
            </Button>
            <Tool
              className="ml-auto"
              icon={Trash2}
              label="Discard draft"
              onClick={() => dismiss(true)}
              disabled={pending}
            />
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}
