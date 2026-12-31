import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { mailApi } from "./api";
import { draftFor } from "./model";
import { fixture } from "./fixtures";
import { filterMail } from "./model";
import { initials, localPart, shortAddress } from "./format";

afterEach(() => vi.unstubAllGlobals());
const box = { id: "inbox-a", address: "agent@example.test" };
const api = mailApi({ token: "test", inbox: box.id });
function received(id: string) {
  return {
    id,
    inbox_id: box.id,
    address: box.address,
    created_at: 200,
    envelope_from: "sender@example.test",
    subject: null,
    status: "ready",
  };
}
describe("Worker API", () => {
  it("uses the scoped inbox and the original reply endpoint without duplicating header fields", async () => {
    const fetcher = vi.fn(async (url: string, options: RequestInit) => {
      expect(options.headers).toMatchObject({ Authorization: "Bearer test" });
      expect(options.redirect).toBe("error");
      if (url === "/v1/inboxes/inbox-a") return Response.json({ ...box, active: 1 });
      if (url.endsWith("/mail/inbox?limit=25&inbox_id=inbox-a"))
        return Response.json({ items: [received("123")], next_cursor: null });
      if (url.endsWith("/messages/123"))
        return Response.json({
          status: "ready",
          content: {
            reply_to: [{ address: "reply@example.test" }],
            attachments: [],
            html: "",
            text: "hello",
          },
        });
      expect(url).toBe("/v1/inboxes/inbox-a/messages/123/reply");
      expect(JSON.parse(String(options.body))).toEqual({ text: "Thank you" });
      expect(options.headers).toMatchObject({ "Idempotency-Key": "one-request" });
      throw new Error("Connection interrupted");
    });
    vi.stubGlobal("fetch", fetcher);
    expect((await api.addresses()).items[0].id).toBe(box.id);
    const { mail } = await api.list(false);
    const reply = draftFor(box, { ...mail[0], ...(await api.detail(mail[0])) });
    expect(reply.to).toBe("reply@example.test");
    await expect(api.send({ ...reply, text: "Thank you" }, "one-request")).rejects.toMatchObject({
      status: 0,
    });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
  it("uses one cursor across inboxes and only downloads sent bodies on demand", async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url === "/v1/mail/inbox?limit=25")
        return Response.json({
          items: [
            received("new"),
            { ...received("b"), inbox_id: "other", address: "b@example.test" },
          ],
          next_cursor: "42:abc",
        });
      if (url === "/v1/mail/inbox?limit=25&cursor=42%3Aabc")
        return Response.json({ items: [received("old")], next_cursor: null });
      const send = {
        ...received("sent"),
        status: "accepted",
        idempotency_key: "k",
        to: ["to@example.test"],
        subject: "subject",
      };
      if (url === "/v1/mail/outbox?limit=25&inbox_id=inbox-a")
        return Response.json({ items: [send], next_cursor: null });
      expect(url).toBe("/v1/inboxes/inbox-a/outbox/sent");
      return Response.json({ ...send, payload: { ...send, text: "Body" } });
    });
    vi.stubGlobal("fetch", fetcher);
    const live = mailApi({ token: "test", inbox: "" });
    const first = await live.list(false);
    expect(first.mail.map((item) => item.box.id)).toEqual(["inbox-a", "other"]);
    expect(first.next).toBe("42:abc");
    const last = await live.list(false, undefined, first.next);
    expect(last.next).toBeUndefined();
    expect(last.mail[0].id).toBe("old");
    const sent = (await live.list(true, box.id)).mail[0];
    expect(sent.text).toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(await live.detail(sent)).toMatchObject({ text: "Body", status: "accepted" });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
  it("preserves unknown outcomes and a caller-assigned key", async () => {
    const fetcher = vi.fn(async (url: string, options: RequestInit) => {
      expect(url).toBe("/v1/inboxes/inbox-a/send");
      expect(options.headers).toMatchObject({ "Idempotency-Key": "test-key" });
      const payload = JSON.parse(String(options.body));
      expect(payload.to).toEqual(["a@example.test", "b@example.test"]);
      return Response.json({
        payload,
        id: "out-1",
        idempotency_key: "test-key",
        status: "unknown",
        created_at: 0,
      });
    });
    vi.stubGlobal("fetch", fetcher);
    const result = await api.send(
      { ...draftFor(box), to: "a@example.test, b@example.test", text: "Test" },
      "test-key",
    );
    expect(result.status).toBe("unknown");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects unexpected response shapes without reflecting sensitive data", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ secret: "reflected token" }));
    await expect(api.addresses()).rejects.toThrow("Unexpected mail service response.");
  });
});
describe("mail presentation", () => {
  it("keeps distinguishing address suffixes and Unicode initials", () => {
    expect(initials("👩🏽‍💻 Priya")).toBe("👩🏽‍💻P");
    expect(initials("Christopher Alexander Montgomery III")).toBe("CM");
    const { boxes } = fixture("worst");
    expect(localPart(boxes[0].address)).toBe("customer-feedback-from-enterprise-onboarding-europe");
    expect(shortAddress(boxes[0].address, 8)).not.toBe(shortAddress(boxes[1].address, 8));
  });
  it("exercises empty, one, page boundary and large lists", () => {
    expect(fixture("empty").mail).toHaveLength(0);
    expect(fixture("one").mail).toHaveLength(1);
    const { mail } = fixture("huge");
    expect(mail).toHaveLength(1284);
    expect(filterMail(mail, "Inbox", undefined, false, "event #13")).toHaveLength(11);
    expect(filterMail(mail, "Inbox", undefined, false, "no match")).toHaveLength(0);
  });
});
