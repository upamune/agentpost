import { afterEach, expect, it, vi } from "vite-plus/test";
import { render, cleanup } from "@testing-library/react";
import { configure, screen, waitFor, within } from "@testing-library/dom";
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
    if (path.endsWith("/messages?limit=25")) return Response.json({ items: [], next_cursor: null });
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
