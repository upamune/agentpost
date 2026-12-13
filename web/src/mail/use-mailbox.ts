import { useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Cursors, MailApi, Page } from "./api";
import type { Box, Draft, Flags, Mail, Mailbox, Folder } from "./model";

type Addresses = Awaited<ReturnType<MailApi["addresses"]>>;
export type Session = { api: MailApi; initial: Addresses };

function useMessages(api: MailApi | undefined, boxes: Box[], sent: boolean, enabled: boolean) {
  const key = ["mail", sent ? "outbox" : "inbox", boxes.map((box) => box.id)];
  return useInfiniteQuery({
    queryKey: key,
    enabled: Boolean(api) && !!boxes.length && enabled,
    initialPageParam: {} as Cursors,
    queryFn: ({ pageParam }): Promise<Page> => {
      if (!api) throw new Error("Connect first.");
      return api.list(boxes, sent, pageParam);
    },
    getNextPageParam: (page) => page.next,
  });
}

export function useMailbox(
  sample: Mailbox,
  session: Session | undefined,
  folder: Folder,
  activeId?: string,
) {
  const api = session?.api;
  const client = useQueryClient();
  const [created, setCreated] = useState<Box[]>([]);
  const [flags, setFlags] = useState<Record<string, Partial<Flags>>>({});
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [sent, setSent] = useState<Mail[]>([]);
  const addresses = useInfiniteQuery({
    queryKey: ["addresses"],
    enabled: !!api,
    initialPageParam: 0,
    initialData: session ? { pages: [session.initial], pageParams: [0] } : undefined,
    queryFn: ({ pageParam }): Promise<Addresses> => {
      if (!api) throw new Error("Connect first.");
      return api.addresses(pageParam);
    },
    getNextPageParam: (page) => page.next_offset ?? undefined,
  });
  const loaded = session
    ? (addresses.data?.pages.flatMap((page) => page.items).filter((box) => box.active) ?? [])
    : sample.boxes;
  const boxes = Array.from(
    new Map([...loaded, ...created].map((box) => [box.id, box])).values(),
  ).map(({ id, address }, index) => ({ id, address, color: index % 6 }));
  const inbox = useMessages(api, boxes, false, true);
  const outbox = useMessages(api, boxes, true, folder === "Outbox");
  const source = folder === "Outbox" ? outbox : inbox;
  const records = new Map<string, Mail>();
  for (const message of session ? [] : sample.mail) records.set(message.id, message);
  for (const item of sent) records.set(item.id, item);
  for (const query of [inbox, outbox]) {
    for (const page of query.data?.pages ?? []) {
      for (const item of page.mail) records.set(item.id, item);
    }
  }
  const active = activeId ? records.get(activeId) : undefined;
  const details = useQuery({
    queryKey: ["message", activeId],
    enabled: !!api && !!active && active.folder !== "Outbox",
    queryFn: () => {
      if (!api || !active) throw new Error("Choose a message.");
      return api.detail(active);
    },
    staleTime: (query) => (query.state.data?.status === "ready" ? Infinity : 0),
  });
  const mail = Array.from(records.values(), (item) => ({
    ...item,
    ...(api ? client.getQueryData<Partial<Mail>>(["message", item.id]) : undefined),
    ...flags[item.id],
  }));
  const update = (items: Mail[], patch: Partial<Flags>) =>
    setFlags((previous) => {
      const result = { ...previous };
      for (const item of items) result[item.id] = { ...previous[item.id], ...patch };
      return result;
    });
  const create = useMutation({
    mutationFn: async (local: string) => {
      const box = api
        ? await api.create(local)
        : {
            id: crypto.randomUUID(),
            address: (local || "cedar-" + crypto.randomUUID().slice(0, 5)) + "@acme.dev",
            token: undefined,
          };
      if (boxes.some((entry) => entry.address === box.address))
        throw new Error("Address already exists.");
      setCreated((prev) => [
        ...prev,
        { id: box.id, address: box.address, color: boxes.length % 6 },
      ]);
      return box;
    },
    retry: false,
    gcTime: 0,
    networkMode: "always",
  });
  const removeDraft = (id: string) => setDrafts((prev) => prev.filter((item) => item.id !== id));
  const send = useMutation({
    mutationFn: async ({ draft, key }: { draft: Draft; key: string }): Promise<Mail> => {
      if (api) return api.send(draft, key);
      return {
        ...draft,
        id: crypto.randomUUID(),
        date: Date.now(),
        key,
        folder: "Outbox",
        status: "demo",
        read: true,
      };
    },
    retry: false,
    networkMode: "always",
    gcTime: 0,
    onSuccess: (result, { draft }) => {
      removeDraft(draft.id);
      setSent((items) => [result, ...items]);
      if (api) void client.invalidateQueries({ queryKey: ["mail", "outbox"] });
    },
  });
  return {
    api,
    boxes,
    addresses,
    mail,
    drafts,
    source,
    details,
    update,
    create,
    send,
    removeDraft,
    save: (draft: Draft) =>
      setDrafts((prev) => [draft, ...prev.filter((item) => item.id !== draft.id)]),
  };
}
export type Store = ReturnType<typeof useMailbox>;
