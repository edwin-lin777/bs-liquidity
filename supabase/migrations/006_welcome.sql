-- The welcome email goes to each user once. This column records when.
-- Empty means not sent yet. Safe to run more than once.

alter table users add column if not exists welcomed timestamptz;
