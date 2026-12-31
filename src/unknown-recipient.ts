import { randomToken, sha256 } from "./common";
import { forwardingAdmission } from "./forwarding-store";
import { mailboxLocalPart } from "./inbox-schema";
import type { Env } from "./types";

/**
 * Handling of mail for an address on the managed domain that has no inbox record:
 * - auto_create (default): create an inbox for that address and deliver into it.
 * - catch_all: deliver into the shared `_catchall@<domain>` inbox, creating it on first use.
 * - ignore: accept at SMTP and silently discard (nothing is created, stored or forwarded).
 */
const MODES = ["auto_create", "catch_all", "ignore"] as const;
type UnknownAddressMode = (typeof MODES)[number];

const CATCHALL_LOCAL_PART = "_catchall";
const AUTO_CREATED_NOTES = "Created automatically when mail first arrived for this address.";
const CATCHALL_NOTES = "Shared inbox for mail sent to unissued addresses.";
const MAX_MESSAGE_ID_LENGTH = 998;

function unknownAddressMode(env: Env): UnknownAddressMode {
  const value = env.AGENTPOST_UNKNOWN_ADDRESS_MODE ?? "auto_create";
  if (!(MODES as readonly string[]).includes(value))
    throw new Error(`Invalid AGENTPOST_UNKNOWN_ADDRESS_MODE: expected one of ${MODES.join(", ")}`);
  return value as UnknownAddressMode;
}

function onManagedDomain(env: Env, address: string): boolean {
  const domain = address.slice(address.lastIndexOf("@") + 1).toLowerCase();
  return address.includes("@") && domain === env.AGENTPOST_EMAIL_DOMAIN.toLowerCase();
}

function firstMessageId(message: ForwardableEmailMessage): string | null {
  const value = message.headers.get("Message-ID")?.trim();
  return value ? value.slice(0, MAX_MESSAGE_ID_LENGTH) : null;
}

/** Returned for mail that is accepted at SMTP but dropped without being stored or forwarded. */
export const DISCARD = "discard" as const;

/**
 * Admit mail for a recipient without an active inbox according to the configured mode.
 * A recipient that still has a (disabled) inbox record is never admitted, so it keeps rejecting.
 * Returns DISCARD when the mail should be accepted and dropped, or null when it should be rejected.
 */
export async function unknownRecipientAdmission(env: Env, message: ForwardableEmailMessage) {
  const mode = unknownAddressMode(env);
  if (!onManagedDomain(env, message.to)) return null;
  const existing = await env.DB.prepare("SELECT 1 FROM inboxes WHERE address = ?")
    .bind(message.to.toLowerCase())
    .first();
  if (existing) return null;
  if (mode === "ignore") return DISCARD;
  return mode === "catch_all" ? catchallAdmission(env, message) : autoCreateAdmission(env, message);
}

async function autoCreateAdmission(env: Env, message: ForwardableEmailMessage) {
  const recipient = message.to.toLowerCase();
  const localPart = mailboxLocalPart.safeParse(recipient.slice(0, recipient.lastIndexOf("@")));
  return localPart.success
    ? ensureInbox(env, message, localPart.data, AUTO_CREATED_NOTES, "inherit")
    : null;
}

async function catchallAdmission(env: Env, message: ForwardableEmailMessage) {
  const inbox = await ensureInbox(env, message, CATCHALL_LOCAL_PART, CATCHALL_NOTES, "off");
  // An inbox an OAuth agent claimed under the catch-all name must not receive other mail.
  if (!inbox || inbox.owner_id !== null) return null;
  // Mail routed to the shared catch-all bypasses even an explicit forwarding override.
  return { ...inbox, forward_destination: null, catchall: true as const };
}

/**
 * Create the inbox for localPart unless its address exists, then read it through normal admission.
 * The address UNIQUE constraint makes concurrent arrivals converge on one inbox, and a disabled
 * inbox is never recreated. Set forwarding only for the new row so the first message uses the
 * initial policy and concurrent arrivals cannot overwrite an existing override.
 */
async function ensureInbox(
  env: Env,
  message: ForwardableEmailMessage,
  localPart: string,
  notes: string,
  initialForwarding: "inherit" | "off",
) {
  const address = `${localPart}@${env.AGENTPOST_EMAIL_DOMAIN.toLowerCase()}`;
  const id = crypto.randomUUID();
  const now = Date.now();
  // The token is never revealed; administrators can rotate it to issue one.
  const tokenHash = await sha256(randomToken());
  const [created] = await env.DB.batch<{ id: string }>([
    env.DB.prepare(`INSERT INTO inboxes (id, address, label, token_hash, created_at, owner_id, notes, urls_json,
      auto_created_at, auto_created_message_id) VALUES (?, ?, ?, ?, ?, NULL, ?, '[]', ?, ?)
      ON CONFLICT(address) DO NOTHING RETURNING id`).bind(
      id,
      address,
      localPart,
      tokenHash,
      now,
      notes,
      now,
      firstMessageId(message),
    ),
    env.DB.prepare(`INSERT INTO inbox_forwarding (inbox_id, mode, destination, updated_at)
      SELECT id, ?, NULL, ? FROM inboxes WHERE id = ?`).bind(initialForwarding, now, id),
  ]);
  if (created?.results.length)
    console.log(JSON.stringify({ event: "inbox_auto_created", inbox_id: id }));
  return forwardingAdmission(env, address);
}
