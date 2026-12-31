-- The per-inbox indexes still serve address filters and owned inboxes.
CREATE INDEX messages_feed ON messages(created_at DESC, id DESC, inbox_id);
CREATE INDEX outbox_feed ON outbox(created_at DESC, id DESC, inbox_id);
PRAGMA optimize;
