import { Archive, Mail as Envelope, MailOpen, Star, StarOff, Trash2, Undo2 } from "lucide-react";
import type { Flags, Folder, Mail } from "@/mail/model";

export function messageActions(
  items: Mail[],
  folder: Folder,
  change: (patch: Partial<Flags>) => void,
) {
  const starred = items.length > 0 && items.every((item) => item.star);
  const read = items.some((item) => !item.read);
  const restore = items.length
    ? items.every((item) => item.folder === "Archive" || item.folder === "Trash")
    : folder === "Archive" || folder === "Trash";
  const mutable =
    folder !== "Outbox" && folder !== "Drafts" && !items.some((item) => item.folder === "Outbox");
  const trash = items.length ? items.some((item) => item.folder !== "Trash") : folder !== "Trash";
  return {
    star:
      items.length && folder !== "Drafts"
        ? {
            label: starred ? "Remove star" : "Add star",
            icon: starred ? StarOff : Star,
            run: () => change({ star: !starred }),
          }
        : undefined,
    read: mutable
      ? {
          label: read ? "Mark as read" : "Mark as unread",
          icon: read ? MailOpen : Envelope,
          run: () => change({ read }),
        }
      : undefined,
    archive: mutable
      ? {
          label: restore ? "Move to inbox" : "Archive",
          icon: restore ? Undo2 : Archive,
          run: () => change({ folder: restore ? "Inbox" : "Archive" }),
        }
      : undefined,
    trash:
      mutable && trash
        ? {
            label: "Move to trash",
            icon: Trash2,
            run: () => change({ folder: "Trash" }),
          }
        : undefined,
  };
}
