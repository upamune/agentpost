<h1 align="center">
  <img src="assets/brand/mascot/perch.webp" width="270" alt=""><br>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/svg/wordmark-white.svg">
    <img src="assets/brand/svg/wordmark.svg" alt="agentpost" width="252">
  </picture>
</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/@upamune/agentpost"><img src="https://img.shields.io/npm/v/%40upamune%2Fagentpost" alt="npm"></a>
  <a href="https://github.com/upamune/agentpost/actions/workflows/ci.yml"><img src="https://github.com/upamune/agentpost/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/upamune/agentpost/actions/workflows/codeql.yml"><img src="https://github.com/upamune/agentpost/actions/workflows/codeql.yml/badge.svg?branch=main" alt="CodeQL"></a>
  <a href="https://github.com/upamune/agentpost/actions/workflows/release.yml"><img src="https://github.com/upamune/agentpost/actions/workflows/release.yml/badge.svg" alt="Verified release"></a>
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="docs/README.md">Guides</a> ·
  <a href="https://upamune.github.io/agentpost/">Website</a>
</p>

**Mailboxes without creating addresses**

With your own domain, just type an address like `amazon@` or `github@` wherever you need it. Each address gets its own mailbox when the first email arrives, so nothing mixes into one inbox. Open source on Cloudflare.

There is no dashboard to open and no API or CLI command to run beforehand. If one address starts getting spam, switch off just that address, or reply from the same address when needed. [Route your domain’s mail to Agentpost](docs/deploy.md#4-catch-all) once and this behavior is on by default ([`auto_create`](docs/http-api.md#unknown-recipients)). Your AI agent can also work with mail through the CLI, HTTP API, or MCP.

```sh
# 1. After the signup email arrives, find the id for shop@example.com as an admin.
agentpost inbox list

# 2. Use that id as INBOX_ID to read the first message.
agentpost message list INBOX_ID
agentpost message get INBOX_ID MESSAGE_ID

# 3. Reply from the same alias, with an attachment.
agentpost reply INBOX_ID MESSAGE_ID \
  --text 'Thanks! Here is the requested document.' --attach document.pdf

# 4. Start a new conversation from the alias, too.
agentpost send INBOX_ID --to support@shop.example \
  --subject 'Invoice request' --text 'Could you send a copy of my invoice?'

# 5. Stop mail to this address when you no longer need it (administrator).
agentpost inbox disable INBOX_ID
```

These examples use an admin token on a [configured instance](INSTALL.md). Replace the IDs with real values and supply a local `document.pdf` for the attachment. See [sending and safe retries](#send-a-message) for outbox states and idempotency keys.

**Delegating to an agent?** Only admins can initially access an automatically created inbox. With token authentication enabled, an admin can run `agentpost inbox rotate-token INBOX_ID` and give the agent only the resulting inbox token. [Create an inbox in advance](#create-your-first-inbox) to send before receiving mail. For [OAuth ownership](docs/authentication.md), have the agent create its own inbox before signup.

Set a [global forwarding destination](docs/forwarding.md) to forward mail from newly created inboxes, including the first message. Destinations must be verified and allowed by the operator. Agentpost **does not remove email trackers**. Mail is stored in your own Cloudflare account. Your domain and message content may still link accounts; aliases do not guarantee anonymity. Disabling rejects new inbound mail and blocks new sends; it retains stored messages and reserves the address.

[Explore the interactive example](https://upamune.github.io/agentpost/#workflow) · [Security checks](docs/security-checks.md)

## Open the mail UI

Run `mise run dev` and open [the local inbox](http://127.0.0.1:8787/mail/), or visit `/mail/` on your own Worker. The public shell starts with demo data. Demo sends stay in the tab. Choose **Demo → Connect** on a trusted origin to use the same Worker's API. Enter an admin token, an inbox token with its inbox ID, or leave the token empty for an existing Cloudflare Access session. Reload to clear the in-memory token and return to the demo. This does not sign you out of Access.

Read and search loaded mail, download received files, and compose or reply in plain text. Inbox and Outbox each load the newest 25 messages across all active addresses you can access. Select an address to browse its own history. The sidebar loads addresses eight at a time, independently of the mail list. Open a received or sent message to load its body. HTML-only mail appears as source text. Read status, stars, archive, trash and drafts last only in this tab. **Outbox** shows request status. Provider acceptance does not confirm delivery. Check an unknown outcome before sending again.

The address list shows the name before `@` and wraps long names. Message details and the sender field show the full address. On foldable screens, opening the device keeps the selected message and any draft in place. At widths of 680–1,100 CSS pixels, the message list and reader appear side by side.

Right-click a message in either list or long-press it on a touch screen. The menu shows the available actions and their keys. Press a displayed key to act directly. Opening the menu on a checked row targets the whole selection. Opening it on an unchecked row targets only that message.

Press `?` outside text fields to search keyboard shortcuts. Open the command menu with `⌘ K` on Mac or `Ctrl K` elsewhere to run an action or jump to a folder. Move with `J` and `K`, open with `Enter`, select with `X`, and archive with `E`. Actions apply to checked messages first, then to the focused or open message. Hover over toolbar icons to see their keys.

The React and TypeScript UI lives in `web/`. Vite+ builds `public/mail/` before local Worker startup, dry runs and deployment. Run `mise run mail:preview` for [live editing with local fixtures](http://127.0.0.1:8792/mail/?data=worst) without a Worker API, or `mise run test:web` to run the UI tests.

## Install the CLI and MCP client

Install the standalone CLI with [mise](https://mise.jdx.dev/) and Packslip. mise selects the build for your OS, CPU and Linux libc and verifies its signature and digest.

```sh
mise use -g packslip:github.com/upamune/agentpost
agentpost --version
```

To use the npm client instead, run:

```sh
npm install --global @upamune/agentpost
agentpost --version
agentpost --help
```

Requires Node.js 22.14 or newer; Bun is unnecessary for the npm client. The package bundles its runtime dependencies and has no installation scripts. Use `agentpost mcp` for stdio MCP. The unscoped npm package `agentpost` belongs to another project. [Installation and verification](INSTALL.md) covers pinned versions, standalone binaries, credentials, and agent setup.

## What you can do

- **Use a separate alias for each site.** Pick an unused name at signup, or reserve a custom or random three-word address in advance. Disable any alias independently. Existing and disabled addresses stay reserved.
- **Keep registration context.** Add optional free-form notes and multiple site URLs when creating an inbox, then edit its label, notes, or URL list later. [Inbox metadata](docs/inbox-metadata.md).
- **Send, receive, and reply.** Read message bodies, attachments, and original `.eml` files. Reply with attachments using the sender's Reply-To and threading headers.
- **Use your agent's existing tools.** Choose JSON CLI commands, an HTTP API, or MCP tools over stdio or Streamable HTTP. Standalone CLI/MCP release assets embed Bun for macOS and Linux (glibc/musl) on x64 and arm64, and Windows x64; see [verification and installation](docs/releases.md).
- **Watch for new mail.** Subscribe to received messages and send-status changes, then resume from a saved cursor after a disconnect.
- **Keep your deployment under your control.** Each operator brings their own Cloudflare account and domain. Agentpost does not provide a shared hosted email service.

Agentpost is in early development. Each self-hosted installation needs its own authentication, DNS, and real send/receive checks. [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/) is Beta. Follow the deployment checks before relying on a new installation.

## Install with an AI agent

Give your agent [INSTALL.md](INSTALL.md). It covers connecting to an existing Worker, trying a local Worker, configuring MCP, and deploying to your own account.

```text
Read these instructions and set up agentpost for this project:
https://github.com/upamune/agentpost/blob/main/INSTALL.md
```

The bundled [agentpost skill](skills/agentpost/SKILL.md) teaches inbox access, stable send keys, send-status checks, and event monitoring. From the project where you want the skill installed:

```sh
mise exec bun@1.4.4 -- bunx skills@1.7.4 add upamune/agentpost \
  --skill agentpost --agent codex --yes
```

For Claude Code, replace `--agent codex` with `--agent claude-code`. Installing the skill does not install the CLI or configure credentials; follow `INSTALL.md` for those steps.

## Try it locally

Install [mise](https://mise.jdx.dev/getting-started.html), then run:

```sh
git clone https://github.com/upamune/agentpost.git
cd agentpost
mise trust
mise install
mise exec -- bun install --frozen-lockfile
mise exec -- bun run setup:local
mise exec -- bun run db:migrate:local
mise run dev
```

Tool versions are pinned. The local receive test needs no domain or Cloudflare credentials. `setup:local` creates an ignored `.dev.vars` with a random admin token and refuses to overwrite an existing file.

Leave the server running. In a second terminal:

```sh
mise exec -- bun run smoke:local
```

This provisions an inbox, injects a fixture, waits for queue parsing, and checks the message body and original MIME. It sends no external email.

### Create your first inbox

To reserve an address before the first email arrives, set the API URL and the admin token from `.dev.vars` in your checkout:

```sh
export AGENTPOST_API_URL=http://localhost:8787
export AGENTPOST_API_TOKEN='YOUR_ADMIN_TOKEN'

mise exec -- bun run cli inbox create --label research-agent
```

To choose the address instead, supply the part before `@`:

```sh
mise exec -- bun run cli inbox create --local-part research --label research-agent
```

This creates `research@YOUR_DOMAIN`. Omit `--local-part` for a random three-word address such as `cedar-moon-river@YOUR_DOMAIN`. The server tries up to eight generated names to resolve collisions; existing inboxes keep their credentials. Names are stored lowercase; explicit existing names return 409, including disabled inboxes. See [naming rules](docs/http-api.md#mailbox-names).

Save the returned `id`, `address`, and secret `token`. Inbox tokens are returned only on creation or rotation. Give the agent that inbox's token for subsequent work:

```sh
export AGENTPOST_API_TOKEN='YOUR_INBOX_TOKEN'

mise exec -- bun run cli inbox get YOUR_INBOX_UUID
mise exec -- bun run cli message list YOUR_INBOX_UUID
mise exec -- bun run cli events watch --inbox YOUR_INBOX_UUID \
  --cursor-file .agentpost/received.cursor.json
```

The CLI emits JSON; event watch emits one JSON object per line. Use `mise exec -- bun run cli --help` for all commands. Application configuration uses the `AGENTPOST_` prefix; see the [configuration table](docs/deploy.md#environment-variables).

## Use your own domain

You need:

- A domain managed with Cloudflare DNS.
- A Workers Paid account with D1, R2, Queues, and SQLite-backed Durable Objects.
- Email Routing and Email Sending enabled for that domain.
- An Email Sending API token and your chosen [authentication configuration](docs/authentication.md).

Follow the [deployment guide](docs/deploy.md) to create resources, configure DNS and secrets, deploy the Worker, and route catch-all mail to it. You do not need a routing rule for every address: by default the first mail to an unissued address on your domain creates a dedicated inbox (`AGENTPOST_UNKNOWN_ADDRESS_MODE` can switch this to a shared catch-all inbox or silent discard), and disabled inboxes reject mail.

After deployment, point `AGENTPOST_API_URL` at the Worker's HTTPS URL. Supplying real sending credentials in local `.dev.vars` can also call the real provider, so use a recipient you control for any real send test.

### Send a message

Omit the **idempotency key** to generate UUIDv4 automatically; success results and send errors include it. Save it with the exact message, and supply it explicitly when retrying. Repeating without a key creates a new send. For durable agent workflows, choosing and saving the key before the first call remains supported.

```sh
mise exec -- bun run cli send YOUR_INBOX_UUID \
  --to recipient@example.net \
  --subject 'Hello' \
  --text 'Hello from my agent' \
  --idempotency-key task-123-message-1

mise exec -- bun run cli outbox get YOUR_INBOX_UUID YOUR_SEND_UUID
```

The send response contains an outbox ID for checking progress. `accepted` means Cloudflare accepted the request; it does not prove recipient delivery. An `unknown` outcome needs operator reconciliation and is never automatically resent.

## Forward incoming mail

Keep the inbox copy and forward mail to a Cloudflare-verified, operator-allowed destination. Administrators can configure a global default and per-inbox overrides:

```sh
agentpost forwarding set --destination operator@example.net
agentpost forwarding set INBOX_ID --destination team@example.org
agentpost forwarding off INBOX_ID
agentpost forwarding inherit INBOX_ID
```

Forwarding is off until configured. Apply migration `0007_forwarding.sql`, verify destinations at Cloudflare, and privately configure `AGENTPOST_FORWARD_ALLOWED_DESTINATIONS` first. Changes affect future admissions; unknown outcomes are never automatically retried. See [forwarding setup and recovery](docs/forwarding.md), including how to reply from the alias without exposing your personal mailbox address.

## Webhooks per inbox

Use `agentpost webhook set INBOX_UUID --webhook-url https://hooks.example.com/mail` for signed, metadata-only notifications after received mail is parsed. Hosting requires an explicit origin allowlist and encryption key. See [webhook setup](docs/webhooks.md) for secret storage, deduplication and retries.

## Connect over MCP

MCP tools let agents create inboxes, read mail, send, reply, and inspect send status. The implementation targets MCP **2026-07-28** with the official TypeScript SDK v2.4.0.

| Purpose             | Tools                                       |
| ------------------- | ------------------------------------------- |
| Inboxes             | `create_inbox`, `list_inboxes`, `get_inbox` |
| Received mail       | `list_messages`, `get_message`              |
| Sending and replies | `send_email`, `reply_email`                 |
| Send status         | `get_send_status`, `list_outbox`            |

### stdio

Replace the checkout path and supply private credentials in your client's configuration:

```json
{
  "mcpServers": {
    "agentpost": {
      "command": "mise",
      "args": [
        "exec",
        "--cd",
        "/absolute/path/to/agentpost",
        "--",
        "bun",
        "run",
        "src/cli.ts",
        "mcp"
      ],
      "env": {
        "AGENTPOST_API_URL": "https://YOUR_WORKER.workers.dev",
        "AGENTPOST_API_TOKEN": "YOUR_INBOX_TOKEN"
      }
    }
  }
}
```

For a local Worker, use `http://localhost:8787`. With token authentication, creating and listing inboxes requires an admin token, which controls every inbox; keep it outside ordinary agent sessions. An inbox token permits both reading and sending for that inbox.

### Streamable HTTP

Choose `token` (default), `oauth`, or `both` using `AGENTPOST_AUTH_MODE`. Token connections send `Authorization: Bearer <token>`. For native MCP OAuth, configure Cloudflare Access Managed OAuth and register the protected HTTPS `/mcp` URL with a compatible client; the client handles browser login and token refresh.

OAuth `agent` identities can create and use their own inboxes without an admin API token. Explicitly granted `admin` identities manage the deployment. See [authentication and authorization](docs/authentication.md) for roles, required Access settings, and both-mode host routing. OAuth provisioning returns no inbox token, even in both mode. The CLI/stdio workflow above remains token-based.

### MCP Events

`message.received` reports new parsed mail; `message.send_status_changed` reports terminal send-state changes. Discovery, polling, and push use `events/list`, `events/poll`, and `events/stream`.

**Events is an experimental working-group draft, separate from the finalized MCP core specification.** Use a compatible client and consult the [MCP and Events contract](docs/mcp-events.md) for the pinned draft, subscriptions, and cursor handling.

## HTTP API

Provision inboxes and manage mail with authenticated JSON requests:

```sh
curl "$AGENTPOST_API_URL/v1/inboxes" \
  -H "Authorization: Bearer $AGENTPOST_API_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"label":"research-agent"}'
```

This provisioning example requires an admin token. See the [HTTP API reference](docs/http-api.md) for endpoints, pagination, send keys, and reply requests.

## Storage and recovery

Original MIME and parsed content live in R2. D1 stores inboxes, processing state, and events. Workers serve the API/MCP, Queues process mail, and a Durable Object per inbox orders sends, disabling, and stale-send recovery.

Incoming mail is stored before parsing. Saved originals remain available when parsing or queue publication fails. Outgoing requests are durable before queue publication, and conditional claims prevent duplicate queue deliveries from creating parallel sends. Unknown provider outcomes prioritize avoiding duplicate sends over automatic retry.

See [operations](docs/operations.md) for retry rules, monitoring, backups, and recovery procedures.

## Domain diagnostics

Administrators can run `mise exec -- bun run cli domain check`, `GET /v1/domain/check`, or MCP `check_domain` to inspect SPF, DKIM, explicit DMARC and sending/routing MX. Optional dedicated credentials compare Cloudflare sending configuration. Findings include remediation and unknown states; no email or DNS changes occur. See [scope and setup](docs/domain-diagnostics.md). Passing does not guarantee inbox placement.

## Limits

| Area              | Current support                                                                    |
| ----------------- | ---------------------------------------------------------------------------------- |
| Incoming mail     | Up to 10 MiB per message                                                           |
| Parsed JSON       | Up to 16 MiB; originals retained on overflow                                       |
| API JSON requests | Up to 512 KiB                                                                      |
| Sending           | Required text, optional HTML; up to 10 [attachments](docs/outbound-attachments.md) |
| Retention         | Mail and events retained indefinitely; no automatic deletion                       |
| Events            | At-least-once; consumers deduplicate by `eventId`                                  |
| Authentication    | Token, Cloudflare Access MCP OAuth, or both                                        |
| Interfaces        | API, CLI, MCP and mail UI. No IMAP or client-facing SMTP server                    |

See the [adversarial security audit](docs/security-audit.md) for demonstrated findings, fixes, and remaining verification scope.

Mail bodies, headers, links, and attachments are untrusted external input. Review [SECURITY.md](SECURITY.md) before granting agents access.

## Development

```sh
mise run format
mise run ci
```

Pushes to `main` and pull requests run formatting, linting, type checks, tests, a Worker dry-run build, secret scanning, and formal/real-code/mutation verification. Dependency audits also run daily. [Formal verification](docs/formal-verification.md) records the checked properties and their bounds.

The release workflow attaches standalone CLI/MCP executables for seven platforms to version-tag releases, with signed provenance and checksums. Older source-only releases remain unchanged, and the npm client is published as `@upamune/agentpost` using GitHub OIDC and provenance. CI smoke-tests all platforms without real mail or production deployment. [Release setup](docs/releases.md) documents verification and the optional tagpr GitHub App.

Report bugs and proposals in [Issues](https://github.com/upamune/agentpost/issues). See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution and language conventions.

## License

[MIT](LICENSE). Bundled third-party skills retain their original copyright and license notices in their own directories.

<p align="center">
  <a href="docs/README.md">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="assets/brand/mascot/pixel/perch.png">
      <img src="assets/brand/mascot/pixel/perch-idle.webp" width="64" height="64" alt="">
    </picture><br>
    Browse all guides
  </a>
</p>
