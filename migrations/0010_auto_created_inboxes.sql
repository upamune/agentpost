-- Inboxes created automatically when mail first arrives for an unissued address.
-- NULL auto_created_at means the inbox was provisioned explicitly.
ALTER TABLE inboxes ADD COLUMN auto_created_at INTEGER;
ALTER TABLE inboxes ADD COLUMN auto_created_message_id TEXT CHECK(length(auto_created_message_id) <= 998);
-- AGENTPOST_UNKNOWN_ADDRESS_MODE replaces the provisioned catch-all record; _catchall@ is found by address.
DELETE FROM maintenance WHERE key = 'catchall_inbox_id';
