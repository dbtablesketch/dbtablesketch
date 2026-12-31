-- Photos for avatars (AC-07, decision D40): one small JPEG for each account, made by the browser. The
-- server never decodes it. `avatar_id` is random and the only thing its address holds, so a new photo
-- has a new address. Deleting a user deletes their photo.
CREATE TABLE user_avatars (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    avatar_id TEXT NOT NULL UNIQUE,
    image BYTEA NOT NULL
);
