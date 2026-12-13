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
const received = Schema.Struct({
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
const outbox = Schema.Struct({
  items: Schema.Array(outgoing),
  next_offset: Schema.NullOr(Schema.Number),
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
function outboxMail(box: Box, row: typeof outgoing.Type): Mail {
  const { to, subject, text } = row.payload;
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
export type Cursors = Record<string, number | string | null>;
export interface Page {
  mail: Mail[];
  next?: Cursors;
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
  async function list(boxes: Box[], sent: boolean, cursors: Cursors): Promise<Page> {
    const next: Cursors = {};
    const batches = await Promise.all(
      boxes.map(async (box): Promise<Mail[]> => {
        const cursor = cursors[box.id];
        if (cursor === null) {
          next[box.id] = null;
          return [];
        }
        const path = inboxPath(box.id);
        if (sent) {
          const page = await json(outbox, path + "/outbox?limit=25&offset=" + (cursor ?? 0));
          next[box.id] = page.next_offset;
          return page.items.map((row) => outboxMail(box, row));
        }
        const page = await json(
          messages,
          path + "/messages?limit=25" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
        );
        next[box.id] = page.next_cursor;
        return page.items.map((row) => ({
          id: row.id,
          box,
          date: row.created_at,
          status: row.status,
          name: row.envelope_from.split("@")[0],
          from: row.envelope_from,
          subject: row.subject,
          folder: "Inbox",
          files: [],
        }));
      }),
    );
    return {
      mail: batches.flat(),
      next: Object.values(next).some((value) => value !== null) ? next : undefined,
    };
  }
  async function detail(item: Mail): Promise<Partial<Mail>> {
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
    return outboxMail(box, result);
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
