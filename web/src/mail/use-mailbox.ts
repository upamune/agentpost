import { useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { MailApi, Page } from "./api";
import type { Box, Draft, Flags, Mail, Mailbox, Folder } from "./model";

type Addresses = Awaited<ReturnType<MailApi["addresses"]>>;
export type Session = { api: MailApi; initial: Addresses };

const detailKey = (item?: Mail) => ["message", item?.id, item?.status];

function useMessages(api: MailApi | undefined, sent: boolean, enabled: boolean, address?: string) {
  const key = ["mail", sent ? "outbox" : "inbox", address ?? null];
  return useInfiniteQuery({
    queryKey: key,
    enabled: Boolean(api) && enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }): Promise<Page> => {
      if (!api) throw new Error("Connect first.");
      return api.list(sent, address, pageParam);
    },
    getNextPageParam: (page) => page.next,
  });
}

export function useMailbox(
  sample: Mailbox,
  session: Session | undefined,
  folder: Folder,
  activeId?: string,
  address?: string,
) {
  const api = session?.api;
  const client = useQueryClient();
  const [created, setCreated] = useState<Box[]>([]);
  const [marked, setMarked] = useState(new Map<string, { item: Mail; patch: Partial<Flags> }>());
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
  const isSent = folder === "Outbox";
  const inbox = useMessages(api, false, !address && !isSent);
  const outbox = useMessages(api, true, !address && isSent);
  const scoped = useMessages(api, isSent, !!address, address);
  const source = address ? scoped : isSent ? outbox : inbox;
  const records = useMemo(() => {
    const result = new Map<string, Mail>();
    for (const message of api ? [] : sample.mail) result.set(message.id, message);
    for (const item of sent) result.set(item.id, item);
    // Keep local folders accessible after leaving an address whose messages
    // fall outside the loaded pages of the combined feed.
    for (const { item, patch } of marked.values()) {
      if (patch.star || patch.folder) result.set(item.id, item);
    }
    for (const data of [inbox.data, outbox.data, address ? scoped.data : undefined]) {
      for (const page of data?.pages ?? []) {
        for (const item of page.mail) result.set(item.id, item);
      }
    }
    return result;
  }, [api, sample.mail, sent, marked, inbox.data, outbox.data, scoped.data, address]);
  const boxes = useMemo(() => {
    const loaded = api
      ? (addresses.data?.pages.flatMap((page) => page.items).filter((box) => box.active) ?? [])
      : sample.boxes;
    const byId = new Map([...loaded, ...created].map((box) => [box.id, box]));
    // The newest message can belong to an address outside the sidebar page.
    for (const { box } of records.values()) byId.set(box.id, box);
    return Array.from(byId.values());
  }, [api, addresses.data, sample.boxes, created, records]);
  const active = activeId ? records.get(activeId) : undefined;
  const details = useQuery({
    queryKey: detailKey(active),
    enabled: !!api && !!active,
    queryFn: () => {
      if (!api || !active) throw new Error("Choose a message.");
      return api.detail(active);
    },
    staleTime: (query) => {
      const status = query.state.data?.status;
      return status === "ready" ||
        status === "accepted" ||
        (active?.folder === "Outbox" && status === "failed")
        ? Infinity
        : 0;
    },
  });
  const mail = useMemo(
    () =>
      Array.from(records.values(), (item) => ({
        ...item,
        ...(item.id === activeId
          ? details.data
          : api && client.getQueryData<Partial<Mail>>(detailKey(item))),
        ...marked.get(item.id)?.patch,
      })),
    [records, activeId, details.data, api, client, marked],
  );
  const update = (items: Mail[], patch: Partial<Flags>) =>
    setMarked((previous) => {
      const result = new Map(previous);
      for (const item of items) {
        result.set(item.id, {
          item: records.get(item.id) ?? item,
          patch: { ...previous.get(item.id)?.patch, ...patch },
        });
      }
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
      setCreated((prev) => [...prev, { id: box.id, address: box.address }]);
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
