-- Phase 5: scheduled_at — when the user PLANS to do the task (ADR-0009).
--
-- Distinct from due_time, which is the deadline. due_time answers "when is this
-- owed"; scheduled_at answers "when do I intend to work on it" and is the natural
-- start time for a calendar event. Both are nullable and independent.
ALTER TABLE tasks ADD COLUMN scheduled_at timestamptz;
