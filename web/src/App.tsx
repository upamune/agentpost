import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useMediaQuery, useTimeout } from "@mantine/hooks";
import { Inbox } from "lucide-react";
import { Header, Sidebar } from "./components/navigation";
import { messageActions } from "./components/message-actions";
import type { MenuOptions } from "./components/message-menu";
import { Toolbar } from "./components/toolbar";
import { Reader, Row } from "./components/messages";
import type { Panel } from "./components/panels";
import { localPart } from "./mail/format";
import { Button } from "./components/ui/button";
import {
  draftFor,
  filterMail,
  subjectText,
  type Mail,
  type Draft,
  type Folder,
  type Flags,
  type Mailbox,
} from "./mail/model";
import { useMailbox, type Session } from "./mail/use-mailbox";
import { useMailShortcuts, type Actions } from "./mail/shortcuts";
import { cn } from "./lib/utils";

const Editor = lazy(async () => ({ default: (await import("./components/editor")).Editor }));
const Panels = lazy(async () => ({ default: (await import("./components/panels")).Panels }));

interface Props {
  sample: Mailbox;
  session?: Session;
  connect: (session: Session) => void;
}
export function App({ sample }: { sample: Mailbox }) {
  const [session, connect] = useState<Session>();
  return (
    <Account key={session ? "live" : "demo"} session={session} connect={connect} sample={sample} />
  );
}
function Account(props: Props) {
  // Credentials and the query cache share one lifetime. Neither goes into a URL or storage.
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            refetchOnWindowFocus: false,
            staleTime: Infinity,
            networkMode: "always",
          },
          mutations: { retry: false, networkMode: "always" },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Workspace {...props} />
    </QueryClientProvider>
  );
}

function Workspace({ sample, session, connect }: Props) {
  const { folder = "Inbox", address, message } = useSearch({ from: "/" });
  const navigate = useNavigate({ from: "/" });
  const store = useMailbox(sample, session, folder, message, address);
  const [preferences, setPreferences] = useState({ compact: false, size: 25 });
  const [panel, show] = useState<Panel>();
  const [draft, edit] = useState<Draft>();
  const [notice, setNotice] = useState("");
  const { start } = useTimeout(() => setNotice(""), 4000);
  function notify(text: string) {
    setNotice(text);
    start();
  }
  const [cursor, setCursor] = useState<string>();
  const [selection, select] = useState<string[]>([]);
  const [unread, setUnread] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const mobile = useMediaQuery("(max-width: 1000px)");
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const scroll = useRef(0);
  const replyRequest = useRef<string | undefined>(undefined);
  const [order, setOrder] = useState<string[]>([]);
  const box = store.boxes.find((entry) => entry.id === address);
  const items = folder === "Drafts" ? store.drafts : store.mail;
  const current = message ? store.mail.find((item) => item.id === message) : undefined;
  const filtered = useMemo(() => {
    if (!current || !order.includes(current.id))
      return filterMail(items, folder, address, unread, query);
    const byId = new Map(items.map((item) => [item.id, item]));
    return order.flatMap((id) => byId.get(id) ?? []);
  }, [items, current, order, folder, address, unread, query]);
  const unreadCount = useMemo(
    () => filtered.reduce((count, item) => count + Number(!item.read), 0),
    [filtered],
  );
  const currentIndex = current ? filtered.findIndex((item) => item.id === current.id) : -1;
  const { size, compact } = preferences;
  const first =
    (currentIndex >= 0
      ? Math.floor(currentIndex / size)
      : Math.min(page, Math.max(0, Math.ceil(filtered.length / size) - 1))) * size;
  const visible = filtered.slice(first, first + size);
  const targets = current ? [current] : visible.filter((item) => selection.includes(item.id));
  const focused = !current ? visible.find((item) => item.id === cursor) : undefined;
  const actionable = targets.length ? targets : focused && folder !== "Drafts" ? [focused] : [];
  const starred = actionable.every((item) => item.star);
  const title = box ? (folder === "Inbox" ? "" : folder + " · ") + localPart(box.address) : folder;
  const pending = store.source.isFetching || store.addresses.isFetching;
  const error = store.source.error ?? store.addresses.error;
  const canReply =
    current?.status === "ready" &&
    !!(current.replyTo || current.from) &&
    !store.details.isFetching &&
    !store.details.error;
  useEffect(() => {
    setDrawer(false);
  }, [mobile]);
  useEffect(() => {
    document.title = (current ? subjectText(current.subject) : title) + " · agentpost";
  }, [current?.subject, title, message]);
  useEffect(() => {
    select([]);
    if (!message && list.current && !list.current.contains(document.activeElement)) {
      list.current.scrollTop = scroll.current;
    }
  }, [message, folder, address]);

  function route(next: Folder, id?: string, mailId?: string, replace = false) {
    replyRequest.current = undefined;
    void navigate({ to: "/", search: { folder: next, address: id, message: mailId }, replace });
  }
  function reset() {
    setCursor(undefined);
    setOrder([]);
    select([]);
    setPage(0);
    scroll.current = 0;
    if (list.current) list.current.scrollTop = 0;
  }
  function go(next: Folder, id?: string) {
    reset();
    setDrawer(false);
    setQuery("");
    setUnread(false);
    route(next, id);
  }
  function filter(text: string, id?: string) {
    reset();
    setQuery(text);
    show(undefined);
    if (message || id !== address) route(folder, id, undefined, true);
  }
  function open(item: Mail) {
    if (item.folder === "Drafts") {
      edit(store.drafts.find((entry) => entry.id === item.id));
      return;
    }
    if (!current) {
      scroll.current = list.current?.scrollTop ?? 0;
      setOrder(filtered.map((entry) => entry.id));
    }
    if (cursor || current) setCursor(item.id);
    store.update([item], { read: true });
    route(folder, address, item.id, !!current);
  }
  function back() {
    if (currentIndex >= 0) setPage(Math.floor(currentIndex / size));
    route(folder, address, undefined, true);
  }
  function step(delta: number) {
    if (current) {
      const next = filtered[currentIndex + delta];
      if (next) open(next);
      return;
    }
    select([]);
    setCursor(undefined);
    setPage(first / size + delta);
    if (list.current) list.current.scrollTop = 0;
  }
  function write(reply?: Mail) {
    const from = reply?.box ?? box ?? store.boxes[0];
    if (!from) return;
    setDrawer(false);
    edit(draftFor(from, reply));
  }
  // A list result has only the envelope sender. Wait for Reply-To from the reader.
  useEffect(() => {
    if (!replyRequest.current || replyRequest.current !== current?.id) return;
    if (panel || draft || store.details.error) {
      replyRequest.current = undefined;
      return;
    }
    if (store.details.isFetching) return;
    replyRequest.current = undefined;
    if (canReply) edit(draftFor(current.box, current));
  }, [current, panel, draft, canReply, store.details.error, store.details.isFetching]);

  function menuFor(item: Mail): MenuOptions {
    const checked = !current && selection.includes(item.id);
    const items = checked ? targets : [item];
    return {
      items,
      checked,
      open: () => open(item),
      select: !current && item.folder !== "Drafts" ? () => toggleSelection(item) : undefined,
      reply:
        item.status === "ready" && (item.from || item.replyTo) && (item !== current || canReply)
          ? () => {
              if (current === item && canReply) write(item);
              else {
                open(item);
                replyRequest.current = item.id;
              }
            }
          : undefined,
      change: (patch) => change(patch, items),
    };
  }
  function change(patch: Partial<Flags>, items = actionable) {
    store.update(items, patch);
    if (patch.folder && items.some((item) => item.id === cursor)) setCursor(undefined);
    if (items.some((item) => selection.includes(item.id))) select([]);
    show(undefined);
    if (current && patch.star === undefined && items.includes(current)) back();
    else if (current && patch.folder)
      setOrder((ids) => ids.filter((id) => !items.some((item) => item.id === id)));
    if (patch.folder) notify("Moved to " + patch.folder + " in this tab");
  }
  async function download(index?: number) {
    if (!current) return;
    try {
      const blob = store.api
        ? await store.api.download(current, index)
        : new Blob([current.text ?? ""], { type: "text/plain" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download =
        index === undefined
          ? current.id + ".eml"
          : current.files.find((file) => file.index === index)?.filename || "attachment";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      notify("Could not download this file.");
    }
  }
  function toggleSelection(item: Mail) {
    select((prev) =>
      prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id],
    );
  }
  function togglePage() {
    select(targets.length === visible.length ? [] : visible.map((item) => item.id));
  }
  async function refresh() {
    reset();
    if (store.api) {
      const result = await store.addresses.refetch();
      if (result.isError) return;
      if ((await store.source.refetch()).isError) return;
    }
    notify("Mail refreshed");
  }
  function move(delta: number) {
    if (current) {
      step(delta);
      return;
    }
    const index = focused
      ? filtered.indexOf(focused) + delta
      : first + (delta < 0 ? visible.length - 1 : 0);
    const next = filtered[index];
    if (!next) return;
    if (index < first || index >= first + size) {
      select([]);
      setPage(Math.floor(index / size));
    }
    setCursor(next.id);
  }
  function escape() {
    if (drawer) setDrawer(false);
    else if (current) back();
    else if (selection.length) select([]);
    else {
      setCursor(undefined);
      if (
        document.activeElement instanceof HTMLElement &&
        list.current?.contains(document.activeElement)
      )
        document.activeElement.blur();
    }
  }
  const flags = messageActions(actionable, folder, change);
  function openPanel(next: Panel) {
    setDrawer(false);
    show(next);
  }
  const actions: Actions = {
    commands: () => openPanel("commands"),
    shortcuts: () => openPanel("shortcuts"),
    search: () => {
      setDrawer(false);
      requestAnimationFrame(() => {
        search.current?.focus();
        search.current?.select();
      });
    },
    filter: () => show("filter"),
    settings: () => show("settings"),
    compose: store.boxes.length ? () => write() : undefined,
    refresh: !current && folder !== "Drafts" && !pending ? refresh : undefined,
    next: filtered.length ? () => move(1) : undefined,
    previous: filtered.length ? () => move(-1) : undefined,
    open: focused ? () => open(focused) : undefined,
    escape,
    select: focused && folder !== "Drafts" ? () => toggleSelection(focused) : undefined,
    page: !current && visible.length && folder !== "Drafts" ? togglePage : undefined,
    star: flags.star?.run,
    read: actionable.length ? flags.read?.run : undefined,
    archive: actionable.length ? flags.archive?.run : undefined,
    trash: actionable.length ? flags.trash?.run : undefined,
    reply: canReply ? () => write(current) : undefined,
  };
  useMailShortcuts(actions, !!panel || !!draft, drawer);
  const noMail = !store.boxes.length
    ? "No active addresses"
    : query.trim()
      ? "No matching mail"
      : unread
        ? "No unread mail"
        : "No messages here";
  const empty = !pending && !error && !visible.length;
  return (
    <div
      className={cn(
        "workspace",
        drawer && "drawer",
        collapsed && "collapsed",
        compact && "compact",
        (current || targets.length > 0) && "hide-compose",
      )}
    >
      <Header
        drawer={drawer}
        connected={!!session}
        boxes={store.boxes}
        show={show}
        search={search}
        enterList={() => {
          search.current?.blur();
          if (!current && visible.length) setCursor(visible[0].id);
        }}
        query={query}
        onSearch={(text) => filter(text, address)}
        menu={() => (mobile ? setDrawer(!drawer) : setCollapsed(!collapsed))}
      />
      <Sidebar
        drawer={drawer}
        folder={folder}
        address={address}
        boxes={store.boxes}
        mail={store.mail}
        drafts={store.drafts.length}
        canCreate={store.api?.canCreate ?? true}
        show={openPanel}
        go={go}
        compose={() => write()}
        close={() => setDrawer(false)}
        more={store.addresses.hasNextPage ? () => void store.addresses.fetchNextPage() : undefined}
      />
      <main
        inert={drawer}
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[18px] border bg-white shadow-xs"
      >
        <Toolbar
          title={title}
          folder={folder}
          current={current}
          targets={targets}
          visible={visible}
          unread={unread}
          start={current ? Math.max(0, currentIndex) : first}
          total={filtered.length}
          unreadCount={unreadCount}
          step={step}
          back={back}
          change={change}
          more={() => show("more")}
          selectAll={togglePage}
          refresh={refresh}
          actionable={actionable}
          setUnread={(value) => {
            reset();
            setUnread(value);
          }}
        />
        {current ? (
          <Reader
            item={current}
            visible={visible}
            live={!!session}
            loading={store.details.isFetching}
            error={store.details.error}
            retry={() => void store.details.refetch()}
            download={download}
            star={() => change({ star: !current.star })}
            menuFor={menuFor}
            reply={() => write(current)}
          />
        ) : (
          <div
            ref={list}
            className="messages min-h-0 flex-1 overflow-auto overscroll-contain"
            aria-busy={pending}
          >
            {error && (
              <p role="alert" className="flex items-center justify-center gap-2 p-3 text-red-700">
                {error.message}
                <Button
                  variant="outline"
                  onClick={() =>
                    void (store.addresses.error
                      ? store.addresses.refetch()
                      : store.source.refetch())
                  }
                >
                  Try again
                </Button>
              </p>
            )}
            {empty && (
              <div className="my-20 grid justify-items-center gap-4 text-slate-500">
                <Inbox className="size-10" />
                {noMail}
                {!store.boxes.length && store.api?.canCreate && (
                  <Button variant="outline" className="h-11" onClick={() => show("add")}>
                    Create address
                  </Button>
                )}
              </div>
            )}
            {visible.map((item) => (
              <Row
                key={item.id}
                item={item}
                menu={menuFor(item)}
                active={focused === item}
                starHint={actionable.length === 1 && actionable[0] === item}
                focus={() => setCursor(item.id)}
                star={() => store.update([item], { star: !item.star })}
              />
            ))}
            {pending && (
              <p role="status" className="p-4 text-center text-slate-500">
                Loading mail…
              </p>
            )}
            {folder !== "Drafts" &&
              store.source.hasNextPage &&
              first + visible.length >= filtered.length && (
                <Button
                  variant="ghost"
                  className="mx-auto my-5 flex text-primary"
                  disabled={pending}
                  onClick={() => void store.source.fetchNextPage()}
                >
                  Load older mail
                </Button>
              )}
          </div>
        )}
      </main>
      <Suspense
        fallback={
          <p role="status" className="fixed bottom-4 left-4 rounded bg-white p-2">
            Opening…
          </p>
        }
      >
        {panel && (
          <Panels
            key={typeof panel === "string" ? panel : panel.title}
            panel={panel}
            show={show}
            store={store}
            preferences={preferences}
            save={(prefs) => {
              setPreferences(prefs);
              setPage(0);
              show(undefined);
            }}
            connect={(next) => {
              route("Inbox", undefined, undefined, true);
              connect(next);
            }}
            query={query}
            address={address}
            filter={filter}
            star={actions.star}
            actions={actions}
            go={go}
            starred={starred}
            created={(id) => {
              go("Inbox", id);
              notify("Address created");
            }}
          />
        )}
        {draft && (
          <Editor
            draft={draft}
            store={store}
            close={(text, key) => {
              edit(undefined);
              if (key)
                show({
                  title: "Check Outbox",
                  message:
                    "Outcome uncertain. Check Outbox before sending again. Idempotency key: " + key,
                });
              else notify(text);
            }}
          />
        )}
      </Suspense>
      {notice && !drawer && (
        <div
          role="status"
          className="toast pointer-events-none fixed bottom-6 left-1/2 z-40 w-max max-w-[90vw] -translate-x-1/2 rounded-xl bg-slate-900 px-5 py-3 text-sm text-white shadow-lg max-lg:bottom-24"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
