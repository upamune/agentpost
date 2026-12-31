import { applyD1Migrations, reset } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, test, vi } from "vitest";
import app from "../src/api";
import { MAX_MAIL_BYTES } from "../src/common";
import { parseMessage, receive, repairRawIndex } from "../src/inbound";
import type { Env, Inbox, Message } from "../src/types";

const admin = "test-admin-token-with-at-least-32-characters";
const forwardTarget = "owner@example.net";
const forwardingEnv = { AGENTPOST_FORWARD_ALLOWED_DESTINATIONS: JSON.stringify([forwardTarget]) };
const base: Env = { ...env, ...forwardingEnv };
const MODES = ["auto_create", "catch_all", "ignore"] as const;
type Mode = (typeof MODES)[number];
const withMode = (mode: Mode): Env => ({ ...base, AGENTPOST_UNKNOWN_ADDRESS_MODE: mode });

type PublicInbox = {
  id: string;
  address: string;
  label: string;
  notes: string;
  auto_created: { first_received_at: number; first_message_id: string | null } | null;
};

beforeEach(async () => {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

function request(path: string, method = "GET", body?: unknown, token = admin) {
  return app.request(
    `https://mail.test/v1${path}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    base,
  );
}

async function namedInbox(localPart: string) {
  const response = await request("/inboxes", "POST", { local_part: localPart });
  expect(response.status).toBe(201);
  return response.json<{ id: string; address: string; token: string }>();
}

const mime = (to: string, messageId = "<welcome-1@service.example>", body = "Welcome aboard.") =>
  `From: Service <hello@service.example>\r\nTo: ${to}\r\nSubject: Welcome\r\nMessage-ID: ${messageId}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}\r\n`;

function email(to: string, raw = mime(to), rawSize = new TextEncoder().encode(raw).byteLength) {
  const headers = new Headers();
  const messageId = /^Message-ID: (.*)\r$/m.exec(raw)?.[1];
  if (messageId) headers.set("Message-ID", messageId);
  return {
    from: "hello@service.example",
    to,
    headers,
    raw: new Response(raw).body!,
    rawSize,
    canBeForwarded: true,
    setReject: vi.fn(),
    forward: vi.fn(async () => ({ messageId: "native-forward-test" })),
    reply: vi.fn(async () => ({ messageId: "unexpected-reply" })),
  };
}

async function inboxRows() {
  return (await env.DB.prepare("SELECT * FROM inboxes ORDER BY address").all<Inbox>()).results;
}

async function inboxByAddress(address: string) {
  return env.DB.prepare("SELECT * FROM inboxes WHERE address = ?").bind(address).first<Inbox>();
}

async function messages(inboxId: string) {
  return (
    await env.DB.prepare(
      "SELECT * FROM messages WHERE inbox_id = ? ORDER BY envelope_to, created_at, id",
    )
      .bind(inboxId)
      .all<Message>()
  ).results;
}

async function forwardingRows(inboxId: string) {
  return (
    await env.DB.prepare("SELECT status, destination FROM forwarding_deliveries WHERE inbox_id = ?")
      .bind(inboxId)
      .all()
  ).results;
}

async function enableGlobalForwarding() {
  expect((await request("/forwarding", "PUT", { destination: forwardTarget })).status).toBe(200);
}

describe("every mode", () => {
  test.each(MODES)("%s: issued inboxes receive as before and nothing is created", async (mode) => {
    const issued = await namedInbox("orders");
    const incoming = email(issued.address);
    await receive(incoming, withMode(mode));
    expect(incoming.setReject).not.toHaveBeenCalled();
    expect(await inboxRows()).toMatchObject([{ id: issued.id, auto_created_at: null }]);
    expect(await messages(issued.id)).toHaveLength(1);
  });

  test.each(MODES)("%s: a disabled inbox still rejects and is never recreated", async (mode) => {
    const box = await namedInbox("retired");
    expect((await request(`/inboxes/${box.id}`, "PATCH", { active: false })).status).toBe(200);
    const incoming = email(box.address.toUpperCase());
    await receive(incoming, withMode(mode));
    expect(incoming.setReject).toHaveBeenCalledWith("Unknown or disabled recipient");
    expect(await inboxRows()).toHaveLength(1);
    expect((await env.MAIL.list()).objects).toHaveLength(0);
  });

  test.each(MODES)("%s: other domains are rejected without creating anything", async (mode) => {
    const incoming = email("someone@other.example");
    await receive(incoming, withMode(mode));
    expect(incoming.setReject).toHaveBeenCalledWith("Unknown or disabled recipient");
    expect(await inboxRows()).toHaveLength(0);
    expect((await env.MAIL.list()).objects).toHaveLength(0);
  });

  test.each(MODES)("%s: oversized mail is rejected before any inbox is created", async (mode) => {
    const incoming = email("huge@example.com", mime("huge@example.com"), MAX_MAIL_BYTES + 1);
    await receive(incoming, withMode(mode));
    expect(incoming.setReject).toHaveBeenCalledWith("Message exceeds 10 MiB limit");
    expect(await inboxRows()).toHaveLength(0);
    expect((await env.MAIL.list()).objects).toHaveLength(0);
  });

  test("an unset mode defaults to auto_create and an invalid mode fails loudly", async () => {
    await receive(email("default@example.com"), base);
    expect(await inboxByAddress("default@example.com")).toMatchObject({ label: "default" });
    const incoming = email("typo@example.com");
    await expect(
      receive(incoming, { ...base, AGENTPOST_UNKNOWN_ADDRESS_MODE: "catchall" }),
    ).rejects.toThrow("Invalid AGENTPOST_UNKNOWN_ADDRESS_MODE");
    expect(await inboxByAddress("typo@example.com")).toBeNull();
  });
});

describe("auto_create", () => {
  const bindings = withMode("auto_create");

  test("stores the first email and forwards it using the global default", async () => {
    await enableGlobalForwarding();
    const before = Date.now();
    const incoming = email("Signup.Bot@Example.com");
    await receive(incoming, bindings);
    expect(incoming.setReject).not.toHaveBeenCalled();
    expect(incoming.forward).toHaveBeenCalledExactlyOnceWith(forwardTarget, expect.any(Headers));

    const [row] = await inboxRows();
    expect(row).toMatchObject({
      address: "signup.bot@example.com",
      label: "signup.bot",
      owner_id: null,
      active: 1,
      auto_created_message_id: "<welcome-1@service.example>",
    });
    expect(row!.auto_created_at).toBeGreaterThanOrEqual(before);
    expect(row!.auto_created_at).toBe(row!.created_at);
    expect(await (await request(`/inboxes/${row!.id}/forwarding`)).json()).toMatchObject({
      mode: "inherit",
      effective_destination: forwardTarget,
    });
    expect(await forwardingRows(row!.id)).toEqual([
      { status: "accepted", destination: forwardTarget },
    ]);

    const [message] = await messages(row!.id);
    expect(message).toMatchObject({ envelope_to: "Signup.Bot@Example.com", status: "pending" });
    await parseMessage(bindings, message!.id);
    const read = await request(`/inboxes/${row!.id}/messages/${message!.id}`);
    expect(await read.json()).toMatchObject({ subject: "Welcome", status: "ready" });

    const details = await (await request(`/inboxes/${row!.id}`)).json<PublicInbox>();
    expect(details).toMatchObject({
      address: "signup.bot@example.com",
      label: "signup.bot",
      notes: "Created automatically when mail first arrived for this address.",
      auto_created: {
        first_received_at: row!.auto_created_at,
        first_message_id: "<welcome-1@service.example>",
      },
    });
    const listed = await (await request("/inboxes")).json<{ items: PublicInbox[] }>();
    expect(listed.items).toEqual([details]);

    // Later mail is ordinary delivery to the same inbox and keeps the first-arrival record.
    const later = email(
      "signup.bot@example.com",
      mime("signup.bot@example.com", "<welcome-2@service.example>", "Second"),
    );
    await receive(later, bindings);
    expect(later.forward).toHaveBeenCalledExactlyOnceWith(forwardTarget, expect.any(Headers));
    expect(await inboxRows()).toEqual([row]);
    expect(await messages(row!.id)).toHaveLength(2);
  });

  test("inherits later global changes for new mail and respects an explicit off", async () => {
    const to = "shop@example.com";
    const first = email(to);
    await receive(first, base);
    const inbox = (await inboxByAddress(to))!;
    expect(first.forward).not.toHaveBeenCalled();
    expect(await forwardingRows(inbox.id)).toEqual([{ status: "skipped", destination: null }]);

    await enableGlobalForwarding();
    const duplicate = email(to);
    await receive(duplicate, base);
    expect(duplicate.forward).not.toHaveBeenCalled();
    const second = email(to, mime(to, "<second@service.example>"));
    await receive(second, base);
    expect(second.forward).toHaveBeenCalledExactlyOnceWith(forwardTarget, expect.any(Headers));

    const response = await request(`/inboxes/${inbox.id}/forwarding`, "PUT", { mode: "off" });
    expect(response.status).toBe(200);
    const third = email(to, mime(to, "<third@service.example>"));
    await receive(third, base);
    expect(third.forward).not.toHaveBeenCalled();
    expect(await messages(inbox.id)).toHaveLength(3);
  });

  test("concurrent first arrivals create exactly one inbox and keep every message", async () => {
    await enableGlobalForwarding();
    const deliveries = Array.from({ length: 5 }, (_, index) =>
      email(
        "race@example.com",
        mime("race@example.com", `<race-${index}@service.example>`, `Body ${index}`),
      ),
    );
    await Promise.all(deliveries.map((delivery) => receive(delivery, bindings)));
    for (const delivery of deliveries) {
      expect(delivery.setReject).not.toHaveBeenCalled();
      expect(delivery.forward).toHaveBeenCalledExactlyOnceWith(forwardTarget, expect.any(Headers));
    }
    const rows = await inboxRows();
    expect(rows).toHaveLength(1);
    expect(await messages(rows[0]!.id)).toHaveLength(5);
    expect(
      (await env.DB.prepare("SELECT count(*) AS count FROM inbox_forwarding").first())?.count,
    ).toBe(1);
  });

  test("invalid mailbox names are rejected without creating an inbox", async () => {
    for (const to of ["bad!name@example.com", `${"a".repeat(65)}@example.com`]) {
      const incoming = email(to);
      await receive(incoming, bindings);
      expect(incoming.setReject).toHaveBeenCalledWith("Unknown or disabled recipient");
    }
    expect(await inboxRows()).toHaveLength(0);
  });

  test("mail without a Message-ID header records a null first message ID", async () => {
    await receive(email("noid@example.com", "Subject: No id\r\n\r\nBody\r\n"), bindings);
    const [row] = await inboxRows();
    expect(row).toMatchObject({ address: "noid@example.com", auto_created_message_id: null });
    expect(
      (await (await request(`/inboxes/${row!.id}`)).json<PublicInbox>()).auto_created,
    ).toMatchObject({ first_message_id: null });
  });
});

describe("catch_all", () => {
  const bindings = withMode("catch_all");

  test("unknown recipients share one _catchall inbox, created on first use", async () => {
    await enableGlobalForwarding();
    const incoming = email("Prio@Example.com");
    await receive(incoming, bindings);
    expect(incoming.setReject).not.toHaveBeenCalled();
    expect(incoming.forward).not.toHaveBeenCalled();
    const rows = await inboxRows();
    expect(rows).toMatchObject([
      { address: "_catchall@example.com", label: "_catchall", owner_id: null },
    ]);
    const catchall = rows[0]!;
    expect(catchall.auto_created_at).toEqual(expect.any(Number));
    expect(await (await request(`/inboxes/${catchall.id}/forwarding`)).json()).toMatchObject({
      mode: "off",
      effective_destination: null,
    });

    const [message] = await messages(catchall.id);
    expect(message).toMatchObject({ envelope_to: "Prio@Example.com" });
    expect((await env.MAIL.head(message!.raw_key))?.customMetadata).toMatchObject({
      inbox_id: catchall.id,
      envelope_to: "Prio@Example.com",
      forward_status: "skipped",
      forward_destination: "",
    });
    await parseMessage(bindings, message!.id);
    const read = await request(`/inboxes/${catchall.id}/messages/${message!.id}`);
    expect(await read.json()).toMatchObject({
      envelope_to: "Prio@Example.com",
      subject: "Welcome",
    });

    await receive(email("other@example.com"), bindings);
    expect(await inboxRows()).toHaveLength(1);
    expect(await messages(catchall.id)).toHaveLength(2);
  });

  test("identical MIME for several unknown recipients keeps one message per recipient", async () => {
    const raw = mime("undisclosed-recipients:;");
    await receive(email("first@example.com", raw), bindings);
    await receive(email("second@example.com", raw), bindings);
    // A retried SMTP delivery of the same recipient stays deduplicated.
    await receive(email("first@example.com", raw), bindings);
    const catchall = (await inboxByAddress("_catchall@example.com"))!;
    const recipients = async () =>
      (await messages(catchall.id)).map((message) => message.envelope_to);
    expect(await recipients()).toEqual(["first@example.com", "second@example.com"]);
    // Raw-first recovery restores the catch-all index from R2 metadata alone.
    await env.DB.prepare("DELETE FROM forwarding_deliveries").run();
    await env.DB.prepare("DELETE FROM messages").run();
    await repairRawIndex(bindings);
    expect(await recipients()).toEqual(["first@example.com", "second@example.com"]);
  });

  test("never forwards unknown mail, even after an override on the catch-all inbox", async () => {
    await enableGlobalForwarding();
    await receive(email("first@example.com"), bindings);
    const catchall = (await inboxByAddress("_catchall@example.com"))!;
    expect(
      (
        await request(`/inboxes/${catchall.id}/forwarding`, "PUT", {
          mode: "custom",
          destination: forwardTarget,
        })
      ).status,
    ).toBe(200);
    const incoming = email("second@example.com");
    await receive(incoming, bindings);
    expect(incoming.forward).not.toHaveBeenCalled();
    expect(await forwardingRows(catchall.id)).toEqual([
      { status: "skipped", destination: null },
      { status: "skipped", destination: null },
    ]);
  });

  test("concurrent unknown arrivals create one catch-all inbox", async () => {
    const deliveries = ["a", "b", "c", "d"].map((name) => email(`${name}@example.com`));
    await Promise.all(deliveries.map((delivery) => receive(delivery, bindings)));
    for (const delivery of deliveries) expect(delivery.setReject).not.toHaveBeenCalled();
    const rows = await inboxRows();
    expect(rows).toHaveLength(1);
    expect(await messages(rows[0]!.id)).toHaveLength(4);
  });

  test("disabling the catch-all inbox rejects unknown mail", async () => {
    await receive(email("first@example.com"), bindings);
    const catchall = (await inboxByAddress("_catchall@example.com"))!;
    expect((await request(`/inboxes/${catchall.id}`, "PATCH", { active: false })).status).toBe(200);
    const incoming = email("second@example.com");
    await receive(incoming, bindings);
    expect(incoming.setReject).toHaveBeenCalledWith("Unknown or disabled recipient");
    expect(await messages(catchall.id)).toHaveLength(1);
  });

  test("an owned inbox named _catchall never receives other recipients' mail", async () => {
    await env.DB.prepare(
      "INSERT INTO inboxes (id, address, label, token_hash, created_at, owner_id) VALUES (?, ?, '', ?, 1, 'agent-1')",
    )
      .bind(crypto.randomUUID(), "_catchall@example.com", "f".repeat(64))
      .run();
    const incoming = email("secret@example.com");
    await receive(incoming, bindings);
    expect(incoming.setReject).toHaveBeenCalledWith("Unknown or disabled recipient");
    expect((await env.MAIL.list()).objects).toHaveLength(0);
  });
});

describe("ignore", () => {
  test("unknown recipients are accepted and silently discarded", async () => {
    // Global forwarding is configured, yet discarded mail must never be forwarded.
    await enableGlobalForwarding();
    const incoming = email("unknown@example.com");
    await receive(incoming, withMode("ignore"));
    expect(incoming.setReject).not.toHaveBeenCalled();
    expect(incoming.forward).not.toHaveBeenCalled();
    expect(incoming.reply).not.toHaveBeenCalled();
    expect(await inboxRows()).toHaveLength(0);
    expect((await env.MAIL.list()).objects).toHaveLength(0);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM messages").first())?.n).toBe(0);
    expect(
      (await env.DB.prepare("SELECT COUNT(*) AS n FROM forwarding_deliveries").first())?.n,
    ).toBe(0);
  });

  test("addresses that are not valid local parts are discarded too", async () => {
    const incoming = email("not a valid local part!@example.com");
    await receive(incoming, withMode("ignore"));
    expect(incoming.setReject).not.toHaveBeenCalled();
    expect(await inboxRows()).toHaveLength(0);
    expect((await env.MAIL.list()).objects).toHaveLength(0);
  });
});
