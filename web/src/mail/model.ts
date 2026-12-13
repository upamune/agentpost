export const folders = ["Inbox", "Starred", "Outbox", "Drafts", "Archive", "Trash"] as const;
export type Folder = (typeof folders)[number];
export interface Box {
  id: string;
  address: string;
  color: number;
}
export interface Flags {
  read?: boolean;
  star?: boolean;
  folder: "Inbox" | "Archive" | "Trash" | "Outbox" | "Drafts";
}
export interface Mail extends Flags {
  id: string;
  box: Box;
  date: number;
  status: "ready" | "pending" | "failed" | "sending" | "accepted" | "unknown" | "demo" | "draft";
  name?: string | null;
  from: string;
  replyTo?: string;
  to?: string;
  subject: string | null;
  text?: string;
  files: ReadonlyArray<{ index: number; filename?: string | null }>;
  key?: string;
  sample?: boolean;
}
export interface Mailbox {
  boxes: Box[];
  mail: Mail[];
}
export interface Draft extends Mail {
  folder: "Drafts";
  to: string;
  subject: string;
  text: string;
  replyId?: string;
}
export function draftFor(box: Box, reply?: Mail): Draft {
  const subject = reply?.subject ?? "";
  return {
    id: crypto.randomUUID(),
    box,
    date: Date.now(),
    status: "draft",
    from: box.address,
    read: true,
    folder: "Drafts",
    files: [],
    text: "",
    replyId: reply?.id,
    to: reply?.replyTo ?? reply?.from ?? "",
    subject: reply
      ? (/^re:/i.test(subject) ? subject : "Re: " + subject).replace(/\p{Cc}/gu, " ").slice(0, 998)
      : "",
  };
}
export const subjectText = (value?: string | null) => value?.trim() || "(no subject)";
export const sender = (mail: Mail) => mail.name?.trim() || mail.from || "Unknown sender";
export const number = new Intl.NumberFormat().format;
export function filterMail(
  mail: Mail[],
  folder: Folder,
  address: string | undefined,
  unread: boolean,
  search: string,
) {
  const query = search.trim().toLowerCase();
  return mail
    .filter((item) => {
      if ((address && item.box.id !== address) || (unread && item.read)) return false;
      if (folder === "Starred" ? !item.star || item.folder === "Trash" : folder !== item.folder)
        return false;
      return (
        !query ||
        [item.name, item.from, item.to, item.box.address, item.subject, item.text].some((field) =>
          field?.toLowerCase().includes(query),
        )
      );
    })
    .sort((a, b) => b.date - a.date);
}
