import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { Box, Draft, Mail } from "./model";

export interface Credentials {
  token: string;
  inbox: string;
}
const boxSchema = Schema.Struct({
  id: Schema.String,
  address: Schema.String,
  active: Schema.Number,
});
const boxesSchema = Schema.Struct({
  items: Schema.Array(boxSchema),
  next_offset: Schema.NullOr(Schema.Number),
});
const createdSchema = Schema.Struct({
  id: Schema.String,
  address: Schema.String,
  token: Schema.optional(Schema.String),
});
const source = {
  inbox_id: Schema.String,
  address: Schema.String,
};
const received = Schema.Struct({
  ...source,
  id: Schema.String,
  created_at: Schema.Number,
  envelope_from: Schema.String,
  subject: Schema.NullOr(Schema.String),
  status: Schema.Literals(["pending", "failed", "ready"]),
});
const messages = Schema.Struct({
  items: Schema.Array(received),
  next_cursor: Schema.NullOr(Schema.String),
});
const person = Schema.Struct({
  name: Schema.optional(Schema.String),
  address: Schema.optional(Schema.String),
});
const content = Schema.Struct({
  status: received.fields.status,
  content: Schema.NullOr(
    Schema.Struct({
      from: Schema.optional(person),
      reply_to: Schema.optional(Schema.Array(person)),
      text: Schema.String,
      html: Schema.String,
      attachments: Schema.Array(
        Schema.Struct({
          index: Schema.Number,
          filename: Schema.optional(Schema.NullOr(Schema.String)),
        }),
      ),
    }),
  ),
});
const outgoing = Schema.Struct({
  id: Schema.String,
  created_at: Schema.Number,
  idempotency_key: Schema.String,
  status: Schema.Literals(["pending", "sending", "accepted", "failed", "unknown"]),
  payload: Schema.Struct({
    to: Schema.Array(Schema.String),
    subject: Schema.String,
    text: Schema.String,
  }),
});
const sentSummary = Schema.Struct({
  ...source,
  id: Schema.String,
  created_at: Schema.Number,
  idempotency_key: Schema.String,
  status: outgoing.fields.status,
  to: Schema.Array(Schema.String),
  subject: Schema.String,
});
const outbox = Schema.Struct({
  items: Schema.Array(sentSummary),
  next_cursor: Schema.NullOr(Schema.String),
});

const errors: Record<number, string> = {
  400: "Check the submitted fields.",
  401: "Check your token or Access session.",
  403: "Check your permissions and inbox ID.",
  404: "Inbox or message not found.",
  409: "The request conflicts with the current mailbox state.",
  413: "Message too large.",
  429: "Rate limit reached. Wait before trying again.",
  503: "The mail service is unavailable.",
};
export class MailError extends Error {
  constructor(
    readonly status: number,
    reason?: string,
  ) {
    super(reason ?? errors[status] ?? "Mail request failed.");
  }
}
const inboxPath = (id: string) => "/v1/inboxes/" + encodeURIComponent(id);
const messagePath = (box: Box, id: string) =>
  inboxPath(box.id) + "/messages/" + encodeURIComponent(id);
function sourceBox(row: { inbox_id: string; address: string }): Box {
  return { id: row.inbox_id, address: row.address };
}
function outboxMail(
  box: Box,
  row: Omit<typeof outgoing.Type, "payload">,
  content: { to: readonly string[]; subject: string; text?: string },
): Mail {
  const { to, subject, text } = content;
  return {
    id: row.id,
    box,
    date: row.created_at,
    status: row.status,
    subject,
    text,
    from: box.address,
    to: to.join(", "),
    name: "To: " + to.join(", "),
    folder: "Outbox",
    read: true,
    files: [],
    key: row.idempotency_key,
  };
}
export interface Page {
  mail: Mail[];
  next?: string;
}

// Preserve typed errors across the Effect / Query boundary without exposing response bodies.
async function run<A>(effect: Effect.Effect<A, MailError>) {
  const result = await Effect.runPromise(Effect.result(effect));
  if (result._tag === "Failure") throw result.failure;
  return result.success;
}

export function mailApi({ token, inbox }: Credentials) {
  function request(path: string, body?: unknown, key?: string) {
    return Effect.tryPromise({
      try: () =>
        fetch(path, {
          method: body ? "POST" : "GET",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(30000),
          headers: {
            ...(token ? { Authorization: "Bearer " + token } : {}),
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...(key ? { "Idempotency-Key": key } : {}),
          },
          body: JSON.stringify(body),
        }),
      catch: () => new MailError(0, "Could not reach the mail service. Check your connection."),
    }).pipe(
      Effect.flatMap((response) =>
        response.ok ? Effect.succeed(response) : Effect.fail(new MailError(response.status)),
      ),
    );
  }
  function json<S extends Schema.ConstraintDecoder<unknown>>(
    schema: S,
    path: string,
    body?: unknown,
    key?: string,
  ): Promise<S["Type"]> {
    const decode = Schema.decodeUnknownSync(schema);
    return run(
      request(path, body, key).pipe(
        Effect.flatMap((response) =>
          Effect.tryPromise({
            try: async () => decode(await response.json()),
            catch: () => new MailError(0, "Unexpected mail service response."),
          }),
        ),
      ),
    );
  }
  async function addresses(offset = 0) {
    if (inbox) return { items: [await json(boxSchema, inboxPath(inbox))], next_offset: null };
    return json(boxesSchema, "/v1/inboxes?limit=8&offset=" + offset);
  }
  async function list(sent: boolean, address?: string, cursor?: string): Promise<Page> {
    const params = new URLSearchParams({ limit: "25" });
    const filter = inbox || address;
    if (filter) params.set("inbox_id", filter);
    if (cursor) params.set("cursor", cursor);
    if (sent) {
      const page = await json(outbox, "/v1/mail/outbox?" + params);
      return {
        mail: page.items.map((row) => outboxMail(sourceBox(row), row, row)),
        next: page.next_cursor ?? undefined,
      };
    }
    const page = await json(messages, "/v1/mail/inbox?" + params);
    return {
      mail: page.items.map((row) => ({
        id: row.id,
        box: sourceBox(row),
        date: row.created_at,
        status: row.status,
        name: row.envelope_from.split("@")[0],
        from: row.envelope_from,
        subject: row.subject,
        folder: "Inbox",
        files: [],
      })),
      next: page.next_cursor ?? undefined,
    };
  }
  async function detail(item: Mail): Promise<Partial<Mail>> {
    if (item.folder === "Outbox") {
      const row = await json(
        outgoing,
        inboxPath(item.box.id) + "/outbox/" + encodeURIComponent(item.id),
      );
      return { text: row.payload.text, status: row.status };
    }
    const data = await json(content, messagePath(item.box, item.id));
    const parsed = data.content;
    if (!parsed) return { status: data.status };
    const from = parsed.from?.address ?? item.from;
    return {
      status: data.status,
      from,
      name: parsed.from?.name || item.name,
      replyTo: parsed.reply_to?.[0]?.address ?? from,
      files: parsed.attachments,
      text: parsed.text || parsed.html,
    };
  }
  async function send(draft: Draft, key: string) {
    const { box, replyId, text, to, subject } = draft;
    const url = replyId ? messagePath(box, replyId) + "/reply" : inboxPath(box.id) + "/send";
    const body = replyId
      ? { text }
      : { text, subject, to: to.split(",").map((address) => address.trim()) };
    const result = await json(outgoing, url, body, key);
    if (result.idempotency_key !== key) throw new MailError(0, "Unexpected send key.");
    return outboxMail(box, result, result.payload);
  }
  function download(item: Mail, index?: number) {
    const suffix = index === undefined ? "/raw" : "/attachments/" + index;
    return run(request(messagePath(item.box, item.id) + suffix)).then((result) => result.blob());
  }
  return {
    addresses,
    list,
    detail,
    send,
    download,
    canCreate: !inbox,
    create: (local: string) =>
      json(createdSchema, "/v1/inboxes", local ? { local_part: local } : {}),
  };
}
export type MailApi = ReturnType<typeof mailApi>;
