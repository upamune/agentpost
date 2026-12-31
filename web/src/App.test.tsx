import { afterEach, expect, it, vi } from "vite-plus/test";
import { render, cleanup } from "@testing-library/react";
import { configure, fireEvent, screen, waitFor, within } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { RouterProvider } from "@tanstack/react-router";
import { fixture } from "./mail/fixtures";
import { mailRouter } from "./router";

// A lazy dialog can take longer than the DOM library's one-second default during parallel CI.
configure({ asyncUtilTimeout: 5000 });

function setup(data = "demo", narrow = false) {
  history.replaceState(null, "", "/mail/");
  vi.stubGlobal("matchMedia", () => ({
    matches: narrow,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal("scrollTo", vi.fn());
  const router = mailRouter(fixture(data));
  render(<RouterProvider router={router} />);
  return userEvent.setup();
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const button = (name: string | RegExp) => screen.findByRole("button", { name });

it("shows complete local parts in address lists and safely renders untrusted mail", async () => {
  const user = setup("worst");
  const addresses = await screen.findByRole("navigation", { name: "Addresses" });
  expect(addresses.textContent).not.toContain("@");
  const prefix = "customer-feedback-from-enterprise-onboarding-";
  expect(within(addresses).getByRole("button", { name: prefix + "asia" })).toBeDefined();
  await user.click(within(addresses).getByRole("button", { name: prefix + "europe" }));
  await screen.findByRole("heading", { name: prefix + "europe" });
  await user.click(await button(/^Inbox/));
  await user.click(await button(/<script>alert/));
  await screen.findByRole("heading", { name: /<script>alert/ });
  expect(document.querySelector("article script")).toBeNull();
  expect(screen.getByRole("navigation", { name: "Messages on this page" }).textContent).toContain(
    prefix + "asia",
  );
});
it("retains the unread sequence, saves a reply draft and sends only in the demo", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const user = setup();
  await user.click(await button("Unread"));
  await user.click(await button(/Design review notes/));
  await screen.findByText("2 of 6");
  await user.click(await button("Reply"));
  const text = await screen.findByRole("textbox", { name: "Message" });
  await user.type(text, "こんにちは!");
  await user.click(await button("Save draft"));
  await user.click(await button(/^Drafts/));
  await user.click(await button(/To: maya/));
  await screen.findByDisplayValue("こんにちは!");
  await user.click(await button("Send"));
  await screen.findByText("Demo message added to Outbox");
  await user.click(await button("Outbox"));
  await user.click(await button(/To: maya/));
  await screen.findByText("こんにちは!");
  expect(fetcher).not.toHaveBeenCalled();
});
it("refreshes an empty connected account and prevents duplicate sends after losing the response", async () => {
  const calls: RequestInit[] = [];
  let connected = false;
  const fetcher = vi.fn(async (path: string, options: RequestInit) => {
    if (path.startsWith("/v1/inboxes?")) {
      const items = connected ? [{ id: "live", address: "robot@example.test", active: 1 }] : [];
      connected = true;
      return Response.json({ items, next_offset: null });
    }
    if (path.endsWith("/mail/inbox?limit=25"))
      return Response.json({ items: [], next_cursor: null });
    calls.push(options);
    throw new Error("Offline");
  });
  vi.stubGlobal("fetch", fetcher);
  const user = setup();
  await user.click(await button("Demo"));
  await user.click(await button("Connect"));
  await screen.findByText("No active addresses");
  await user.click(await button("Refresh"));
  await button("robot");
  await user.click(await button("Compose"));
  await user.type(await screen.findByLabelText("To"), "someone@example.test");
  const message = await screen.findByRole("textbox", { name: "Message" });
  await user.type(message, "hello");
  const form = message.closest("form")!;
  form.requestSubmit();
  form.requestSubmit();
  await screen.findByRole("heading", { name: "Check Outbox" });
  const key = new Headers(calls[0].headers).get("Idempotency-Key");
  expect(key).toMatch(/^[a-f0-9-]{36}$/);
  expect(screen.getByRole("dialog").textContent).toContain(key);
  expect(calls).toHaveLength(1);
  expect(screen.queryByText("Maya Chen")).toBeNull();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await user.click(await button("Drafts"));
  await screen.findByText("No messages here");
  expect(calls).toHaveLength(1);
});

it("keeps all 64 characters readable when opening the drawer immediately after creation", async () => {
  const user = setup("demo", true);
  const name = "customer-feedback-from-enterprise-onboarding-europe-west-0000001";
  await user.click(await button("Toggle sidebar"));
  await user.click(await button("Create address"));
  const form = within(await screen.findByRole("dialog"));
  await user.type(form.getByLabelText("Address name"), name);
  await user.click(form.getByRole("button", { name: "Create address" }));
  await screen.findByRole("heading", { name });
  await screen.findByText("Address created");
  await user.click(await button("Toggle sidebar"));
  const entry = await button(name);
  expect(entry.querySelector("bdi")?.textContent).toBe(name);
  expect(screen.queryByText("Address created")).toBeNull();
});

it("shows searchable keyboard help and runs commands from the keyboard", async () => {
  const user = setup();
  await button("Compose");
  await user.keyboard("?");
  const help = await screen.findByRole("searchbox", { name: "Search shortcuts" });
  await user.type(help, "archive");
  const results = screen.getAllByRole("listitem");
  expect(results).toHaveLength(1);
  expect(results[0].querySelector("kbd")?.textContent).toBe("E");
  await user.keyboard("{Escape}");
  await user.keyboard("{Meta>}?{/Meta}");
  await screen.findByRole("searchbox", { name: "Search shortcuts" });
  await user.keyboard("{Escape}{Control>}k{/Control}");
  const search = await screen.findByRole("combobox", { name: "Search commands" });
  await waitFor(() => expect(document.activeElement).toBe(search));
  await user.keyboard("go to drafts{Enter}");
  await screen.findByRole("heading", { name: "Drafts" });
});

it("navigates, selects and archives messages without a pointer", async () => {
  const user = setup();
  await button(/Design review notes/);
  await user.keyboard("jxjx");
  expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(2);
  expect(document.activeElement?.textContent).toContain("Design review notes");
  await user.keyboard("e");
  expect(screen.queryByRole("button", { name: /Design review notes/ })).toBeNull();
  await user.keyboard("{Control>}k{/Control}");
  await screen.findByRole("combobox", { name: "Search commands" });
  await user.keyboard("go to archive{Enter}");
  await button(/Design review notes/);
  await user.keyboard("{Control>}a{/Control}");
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Select page" }).checked).toBe(
    true,
  );
  await user.keyboard("{Escape}");
  expect(screen.queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
});

it("keeps shortcuts out of IME composition, text fields and dialogs", async () => {
  const user = setup();
  await button(/Design review notes/);
  fireEvent.keyDown(document.body, { key: "c", isComposing: true });
  fireEvent.keyDown(document.body, { key: "e", keyCode: 229 });
  await user.keyboard("/");
  const search = screen.getByRole("searchbox", { name: "Search mail" });
  await waitFor(() => expect(document.activeElement).toBe(search));
  await user.keyboard("jks?ceu");
  expect(screen.queryByRole("dialog")).toBeNull();
  await user.clear(search);
  await user.keyboard("design review{Enter}");
  await waitFor(() => expect(document.activeElement?.textContent).toContain("Design review notes"));
  await user.keyboard("{Enter}");
  await screen.findByRole("heading", { name: /Design review notes/ });
  await user.keyboard("r");
  const text = await screen.findByRole("textbox", { name: "Message" });
  await user.type(text, "jks?ceu");
  expect(screen.getByDisplayValue("jks?ceu")).toBe(text);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByRole("heading", { name: /Design review notes/ })).toBeDefined();
});

it("keeps focus across page boundaries and returns to the last open message", async () => {
  const user = setup("huge", true);
  await screen.findByText("Workspace event #1");
  await user.keyboard("kj");
  expect(document.activeElement?.textContent).toContain("Workspace event #26");
  await user.keyboard("{Enter}");
  await screen.findByRole("heading", { name: "Workspace event #26" });
  await user.keyboard("j");
  await screen.findByRole("heading", { name: "Workspace event #27" });
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(document.activeElement?.querySelector(".subject")?.textContent).toBe(
      "Workspace event #27",
    ),
  );
  await user.keyboard("kk");
  expect(document.activeElement?.querySelector(".subject")?.textContent).toBe(
    "Workspace event #25",
  );
});

async function menuOn(target: HTMLElement) {
  fireEvent.contextMenu(target, { button: 2, clientX: 240, clientY: 110 });
  const menu = await screen.findByRole("menu", { name: "Message actions" });
  return within(menu);
}

it("scopes menu shortcuts to the right-clicked row or its selection", async () => {
  const user = setup();
  const maya = await button(/Design review notes/);
  const linear = await button(/Your weekly workspace digest/);
  await user.keyboard("jxjx");
  const single = await menuOn(linear);
  const archive = single.getByRole("menuitem", { name: "Archive" });
  expect(archive.getAttribute("aria-keyshortcuts")).toBe("E");
  expect(archive.querySelector("kbd")?.textContent).toBe("E");
  expect(single.getByRole("menuitem", { name: "Reply" }).querySelector("kbd")?.textContent).toBe(
    "R",
  );
  await user.keyboard("e");
  await waitFor(() => expect(linear.isConnected).toBe(false));
  expect(maya.isConnected).toBe(true);
  expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(2);
  const batch = await menuOn(maya);
  batch.getByText("2 messages selected");
  expect(batch.queryByRole("menuitem", { name: "Reply" })).toBeNull();
  await user.click(batch.getByRole("menuitem", { name: "Move to trash" }));
  await waitFor(() => expect(maya.isConnected).toBe(false));
  await user.click(await button("Trash"));
  const trashed = await menuOn(await button(/Design review notes/));
  expect(trashed.queryByRole("menuitem", { name: "Move to trash" })).toBeNull();
  await user.click(trashed.getByRole("menuitem", { name: "Move to inbox" }));
  expect(screen.queryByRole("button", { name: /Design review notes/ })).toBeNull();
});

it("dismisses the menu without opening mail and supports actions in the split reader", async () => {
  const user = setup();
  const maya = await button(/Design review notes/);
  await menuOn(maya);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(maya.closest(".unread")).toBeTruthy();
  await user.click(maya);
  const pane = within(await screen.findByRole("navigation", { name: "Messages on this page" }));
  const sibling = pane.getByRole("button", { name: /Your weekly workspace digest/ });
  await menuOn(sibling);
  await user.keyboard("e");
  await waitFor(() => expect(sibling.isConnected).toBe(false));
  expect(screen.getByRole("heading", { name: "Design review notes" })).toBeDefined();
  const body = document.querySelector("article")!;
  expect(fireEvent.contextMenu(body)).toBe(true);
  expect(screen.queryByRole("menu")).toBeNull();
});

it("loads the actual Reply-To before composing from a received message menu", async () => {
  const fetcher = vi.fn(async (path: string) => {
    if (path.startsWith("/v1/inboxes?"))
      return Response.json({
        items: [{ id: "live", address: "robot@example.test", active: 1 }],
        next_offset: null,
      });
    if (path.endsWith("/mail/inbox?limit=25"))
      return Response.json({
        items: [
          {
            id: "note",
            inbox_id: "live",
            address: "robot@example.test",
            envelope_from: "bounce@example.test",
            subject: "Ticket update",
            created_at: Date.now(),
            status: "ready",
          },
        ],
        next_cursor: null,
      });
    if (path.endsWith("/messages/note"))
      return Response.json({
        status: "ready",
        content: {
          reply_to: [{ address: "help@example.test" }],
          attachments: [],
          text: "Hello",
          html: "",
        },
      });
    throw new Error("Unexpected request");
  });
  vi.stubGlobal("fetch", fetcher);
  const user = setup();
  await user.click(await button("Demo"));
  await user.click(await button("Connect"));
  const menu = await menuOn(await button(/Ticket update/));
  await user.click(menu.getByRole("menuitem", { name: "Reply" }));
  await screen.findByDisplayValue("help@example.test");
  expect(fetcher).toHaveBeenCalledTimes(3);
});

it("loads 64 addresses without refetching mail and opens messages outside the first address page", async () => {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (path: string) => {
    calls.push(path);
    const url = new URL(path, "https://example.test");
    if (url.pathname === "/v1/inboxes") {
      const offset = Number(url.searchParams.get("offset"));
      const items = Array.from({ length: 8 }, (_, i) => ({
        id: "box-" + (offset + i),
        address: "team" + (offset + i) + "@example.test",
        active: 1,
      }));
      return Response.json({ items, next_offset: offset < 56 ? offset + 8 : null });
    }
    if (url.pathname === "/v1/mail/inbox") {
      const scoped = url.searchParams.get("inbox_id");
      return Response.json({
        items: [
          {
            id: scoped ? "older" : "recent",
            inbox_id: scoped ?? "box-63",
            address: scoped ? "team0@example.test" : "team63@example.test",
            subject: scoped ? "Scoped note" : "Recent delivery",
            envelope_from: "a@example.test",
            status: "ready",
            created_at: 100,
          },
        ],
        next_cursor: null,
      });
    }
    if (path === "/v1/inboxes/box-63/messages/recent")
      return Response.json({
        status: "ready",
        content: { text: "Delivery body", html: "", attachments: [] },
      });
    throw new Error("Unexpected request");
  });
  const user = setup();
  await user.click(await button("Demo"));
  await user.click(await button("Connect"));
  await user.click(await button(/Recent delivery/));
  await screen.findByText("Delivery body");
  expect(document.querySelector("article")?.textContent).toContain("team63@example.test");
  for (let i = 1; i < 8; i++) {
    await user.click(await button("Load more addresses"));
    await button("team" + 8 * i);
  }
  expect(calls).toHaveLength(10);
  expect(calls.filter((path) => path.startsWith("/v1/mail/"))).toHaveLength(1);
  expect(screen.getByText("Delivery body")).toBeDefined();
  await user.click(await button("team0"));
  await button(/Scoped note/);
  expect(calls.at(-1)).toBe("/v1/mail/inbox?limit=25&inbox_id=box-0");
});

it("loads older sent summaries once and uses the detail response for a changed outcome", async () => {
  const calls: string[] = [];
  const box = { id: "live", address: "team@example.test", active: 1 };
  const send = {
    id: "letter",
    inbox_id: box.id,
    address: box.address,
    to: ["someone@example.test"],
    created_at: 100,
    subject: "A delivery",
    status: "pending",
    idempotency_key: "send-key",
  };
  vi.stubGlobal("fetch", async (path: string) => {
    calls.push(path);
    if (path.startsWith("/v1/inboxes?")) return Response.json({ items: [box], next_offset: null });
    if (path === "/v1/mail/inbox?limit=25") return Response.json({ items: [], next_cursor: null });
    if (path === "/v1/mail/outbox?limit=25")
      return Response.json({ items: [send], next_cursor: "100:letter" });
    if (path === "/v1/mail/outbox?limit=25&cursor=100%3Aletter")
      return Response.json({
        items: [{ ...send, id: "earlier", subject: "Earlier delivery", created_at: 50 }],
        next_cursor: null,
      });
    if (path === "/v1/inboxes/live/outbox/letter")
      return Response.json({
        ...send,
        status: "unknown",
        payload: { ...send, text: "Request body" },
      });
    throw new Error("Unexpected request");
  });
  const user = setup();
  await user.click(await button("Demo"));
  await user.click(await button("Connect"));
  await user.click(await button("Outbox"));
  await user.click(await button("Load older mail"));
  await button(/Earlier delivery/);
  expect(calls).toHaveLength(4);
  expect(screen.queryByText("Request body")).toBeNull();
  await user.click(await button(/A delivery/));
  await screen.findByText("Request body");
  expect(screen.getByText(/Check the provider records before retrying/)).toBeDefined();
  expect(calls).toHaveLength(5);
});
