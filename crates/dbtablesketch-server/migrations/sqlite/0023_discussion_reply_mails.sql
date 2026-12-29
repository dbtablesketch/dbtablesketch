-- The mails about answers (DS-09.6, decision D27): the number of the message that a person was last
-- mailed about as an answer, NULL for never. As long as they have not read the thread up to it, no
-- other answer in the thread mails them.
ALTER TABLE discussion_reads ADD COLUMN reply_mailed_number INTEGER;
