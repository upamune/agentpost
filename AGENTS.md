# agentpost

Issue random or custom-named email addresses on the operator's own domain and let AI agents send and receive through a Cloudflare API, CLI, and MCP server.

- Before changing authentication, read [authentication and authorization](docs/authentication.md). Keep token/oauth/both explicit, validate Access assertions, and preserve per-identity inbox ownership across token refreshes.
- Manage tools with mise. Use `mise run format|lint|typecheck|test|build|ci`; install dependencies with `mise exec -- bun install --frozen-lockfile`.
- Pin Actions to SHAs with pinact. Manage tasks with `mise exec -- backlog task add|list|show|move <id> done`.
- Keep the Workers API/MCP service independent of the optional mail UI at `/mail/`. Do not introduce TanStack Start.
- Edit the Vite+ React and TypeScript workspace in `web/`. The build regenerates `public/mail/`. Show the full local part before `@` in address lists and wrap long names. Keep the complete address visible when reviewing a message or choosing a sender.
- Keep mailbox metadata quiet. Use plain text for unread counts, address names and delivery states. Avoid colored pills and tag backgrounds for these values.
- Prioritize the operator's main device, Samsung Galaxy Z Fold8 Ultra. Check the cover and unfolded layouts, touch targets, the on-screen keyboard, and continuity when resizing with a message or draft open. Distinguish browser simulations from physical-device checks.
- For UI changes, use `emil-design-eng` for interaction design and the [break-ui skill](https://github.com/emilkowalski/skills/blob/8191efe18fc813cc77854c0b7dc10960d18130fa/skills/break-ui/SKILL.md) for worst-case data. Run `mise run mail:preview` for the local-only fixture switch. Keep stress fixtures out of deployed assets and recheck every state after fixes.
- CLI entry: `mise exec -- bun run cli --help`. Before changing MCP or notifications, read [MCP and Events](docs/mcp-events.md). Verify the finalized MCP core specification separately from the pinned Events draft.
- For agent installation/distribution changes, update [INSTALL.md](INSTALL.md) and `skills/agentpost/`. Installed skills must work without source-checkout-relative paths.
- Before changing mail processing, send state, or recovery, read [operations](docs/operations.md). Preserve raw-first persistence and conditional send claims.
- Cloudflare Email Sending is Beta. Never automatically resend an unknown outcome. Queue publication and provider acceptance do not prove delivery.
- Follow [deployment](docs/deploy.md). Do not report production readiness until domain configuration, authentication, and real send/receive checks pass.
- Local tests, dry-run builds, and local Wrangler checks are allowed. Real email tests require a user-specified recipient first.
- Write implementation comments and application-owned text in English, including generated HTML, CLI/API messages, and MCP descriptions. Preserve user-supplied mail content and Unicode test fixtures.
- Keep repository-wide agent instructions in this English `AGENTS.md` only.
- Write maintained product documentation in English by default and provide Japanese `*.ja.md` counterparts. Update both when behavior, examples, or limits change; preserve upstream and generated artifact languages.

For send, disable, or recovery changes, follow `.agents/skills/verify-outbound-safety/SKILL.md`. For raw persistence, index repair, parsing order, or republishing changes, follow `.agents/skills/verify-inbound-recovery/SKILL.md`. For webhook configuration, dispatch barriers, notification delivery, or generated idempotency keys, follow `.agents/skills/verify-webhook-safety/SKILL.md`. Run `mise run verify`, or `mise run ci` for verification plus the regular checks.
