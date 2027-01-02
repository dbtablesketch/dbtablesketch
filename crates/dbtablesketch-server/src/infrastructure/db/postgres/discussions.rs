//! The discussions in PostgreSQL.

use std::collections::HashSet;

use async_trait::async_trait;
use sqlx::PgConnection;
use time::OffsetDateTime;

use super::{PostgresDatabase, check_level_for_write};
use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::diagrams::service::diagram_not_found;
use crate::features::discussions::anchor::{Anchor, NamedObject};
use crate::features::discussions::pin::pin_change_error;
use crate::features::discussions::repository::{
    AnchorNumbers, DeletedMessage, DiscussionRepository, ListedThread, NewAnchor, NewMessage,
    NewText, NewThread, PagePlace, Participant, PinnedThread, Reader, ReadingPosition,
    StoredMessage, StoredThread, StoredWrite, ThreadFilter, ThreadKind, ThreadStatus,
};
use crate::features::discussions::service::{
    level_to_delete, message_not_found, not_the_author, thread_not_found,
};
use crate::infrastructure::db::discussion_sql::{
    self, AnchorNumbersRow, KnownMessageRow, KnownThreadRow, ListedThreadRow, MentionRow,
    MessageRow, PersonRow, PinnedThreadRow, ReadingPositionRow, ThreadRow, anchor_numbers,
    check_mentions, insert_error, is_by, is_message_sent_again, is_reply_mail_claimed,
    is_thread_sent_again, list_threads_statement, listed_thread, mark_all_read_statement,
    mention_error, new_mentions, people_by_name, pinned_thread, places_with_mentions,
    stored_anchor, stored_message, stored_thread, with_first_mentions, with_mentions,
};
use crate::infrastructure::db::stored_time;

#[async_trait]
impl DiscussionRepository for PostgresDatabase {
    async fn start_thread(
        &self,
        level_check: LevelCheck<'_>,
        new_thread: NewThread,
    ) -> Result<StoredWrite<StoredThread>, AppError> {
        let user_id = level_check.user_id;
        let diagram_id = &new_thread.diagram_id;
        let first_message = &new_thread.first_message;
        // From here until the end writes on this diagram wait, so what is read below stays true.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let known_thread = find_known_thread(&mut transaction, &new_thread.id).await?;
        let known_message = find_known_message(&mut transaction, &first_message.id).await?;
        let is_sent_again = is_thread_sent_again(
            known_thread,
            known_message,
            diagram_id,
            &new_thread.id,
            user_id,
        )?;
        let mut discussion_count = None;
        if !is_sent_again {
            if !new_thread.is_anchor_in_diagram {
                return Err(AppError::AnchorNotFound);
            }
            let mentioned_user_ids = new_mentions(&first_message.mentioned_user_ids, &[]);
            judge_mentions(&mut transaction, diagram_id, user_id, &mentioned_user_ids).await?;
            let stored_at_count = raise_count(&mut transaction, diagram_id).await?;
            discussion_count = Some(stored_at_count);
            sqlx::query(discussion_sql::INSERT_THREAD)
                .bind(&new_thread.id)
                .bind(diagram_id)
                .bind(new_thread.anchor.kind())
                .bind(new_thread.anchor.object_id())
                .bind(user_id)
                .bind(stored_time(first_message.created_at)?)
                .bind(stored_at_count)
                .bind(new_thread.pin.map(|pin| pin.x))
                .bind(new_thread.pin.map(|pin| pin.y))
                .execute(&mut *transaction)
                .await
                .map_err(insert_error)?;
            insert_message(
                &mut transaction,
                &new_thread.id,
                1,
                user_id,
                first_message,
                stored_at_count,
            )
            .await?;
        }
        let message = read_message(&mut transaction, &first_message.id).await?;
        let thread = read_thread(&mut transaction, &new_thread.id, vec![message]).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(StoredWrite {
            answer: thread,
            discussion_count,
        })
    }

    async fn add_message(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        new_message: NewMessage,
    ) -> Result<StoredWrite<StoredMessage>, AppError> {
        let user_id = level_check.user_id;
        // From here until the end writes on this diagram wait, so what is read below stays true.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        require_thread(&mut transaction, diagram_id, thread_id).await?;
        let known_message = find_known_message(&mut transaction, &new_message.id).await?;
        let mut discussion_count = None;
        if !is_message_sent_again(known_message, thread_id, user_id)? {
            let mentioned_user_ids = new_mentions(&new_message.mentioned_user_ids, &[]);
            judge_mentions(&mut transaction, diagram_id, user_id, &mentioned_user_ids).await?;
            let stored_at_count = raise_count(&mut transaction, diagram_id).await?;
            discussion_count = Some(stored_at_count);
            let number = sqlx::query_scalar::<_, i64>(discussion_sql::TAKE_NEXT_NUMBER)
                .bind(thread_id)
                .bind(stored_at_count)
                .fetch_one(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            insert_message(
                &mut transaction,
                thread_id,
                number,
                user_id,
                &new_message,
                stored_at_count,
            )
            .await?;
        }
        let message = read_message(&mut transaction, &new_message.id).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(StoredWrite {
            answer: message,
            discussion_count,
        })
    }

    async fn set_thread_status(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        status: ThreadStatus,
        changed_at: OffsetDateTime,
    ) -> Result<StoredWrite<StoredThread>, AppError> {
        let user_id = level_check.user_id;
        // An answer at the same moment is stored before this write or after it, so the later one
        // decides whether the thread is open.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        require_thread(&mut transaction, diagram_id, thread_id).await?;
        let change = match status {
            ThreadStatus::Resolved => sqlx::query(discussion_sql::RESOLVE_THREAD)
                .bind(thread_id)
                .bind(stored_time(changed_at)?)
                .bind(user_id),
            ThreadStatus::Open => sqlx::query(discussion_sql::REOPEN_THREAD).bind(thread_id),
        };
        let changed = change
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let discussion_count = if changed.rows_affected() > 0 {
            Some(raise_count(&mut transaction, diagram_id).await?)
        } else {
            None
        };
        let thread = read_thread(&mut transaction, thread_id, Vec::new()).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(StoredWrite {
            answer: thread,
            discussion_count,
        })
    }

    async fn attach_thread(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        new_anchor: NewAnchor,
    ) -> Result<StoredWrite<StoredThread>, AppError> {
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        require_thread(&mut transaction, diagram_id, thread_id).await?;
        let thread_before = read_thread(&mut transaction, thread_id, Vec::new()).await?;
        if let Some(field_error) = pin_change_error(thread_before.pin, new_anchor.pin) {
            return Err(AppError::InvalidFields(vec![field_error]));
        }
        if !new_anchor.is_in_diagram {
            return Err(AppError::AnchorNotFound);
        }
        sqlx::query(discussion_sql::ATTACH_THREAD)
            .bind(thread_id)
            .bind(new_anchor.anchor.kind())
            .bind(new_anchor.anchor.object_id())
            .bind(new_anchor.pin.map(|pin| pin.x))
            .bind(new_anchor.pin.map(|pin| pin.y))
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let is_in_place =
            thread_before.anchor == new_anchor.anchor && thread_before.pin == new_anchor.pin;
        let discussion_count = if is_in_place {
            None
        } else {
            Some(raise_count(&mut transaction, diagram_id).await?)
        };
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(StoredWrite {
            answer: StoredThread {
                anchor: new_anchor.anchor,
                last_anchor_name: None,
                pin: new_anchor.pin,
                last_spot: None,
                ..thread_before
            },
            discussion_count,
        })
    }

    async fn change_message(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
        new_text: NewText,
    ) -> Result<StoredWrite<StoredMessage>, AppError> {
        let user_id = level_check.user_id;
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        require_thread(&mut transaction, diagram_id, thread_id).await?;
        let message = require_message(&mut transaction, thread_id, message_id).await?;
        if !is_by(message.author.as_ref(), user_id) {
            return Err(not_the_author());
        }
        if message.text.as_ref() == Some(&new_text.text) {
            return Ok(StoredWrite {
                answer: message,
                discussion_count: None,
            });
        }
        let mentioned_user_ids = new_mentions(&new_text.mentioned_user_ids, &message.mentions);
        judge_mentions(&mut transaction, diagram_id, user_id, &mentioned_user_ids).await?;
        let discussion_count = raise_count(&mut transaction, diagram_id).await?;
        // Before the text: storing a mention waits for a deletion of that account, which may itself
        // want to change the text.
        insert_mentions(
            &mut transaction,
            message_id,
            &mentioned_user_ids,
            discussion_count,
        )
        .await?;
        for person in &message.mentions {
            if !new_text.mentioned_user_ids.contains(&person.id) {
                sqlx::query(discussion_sql::DELETE_MENTION)
                    .bind(message_id)
                    .bind(&person.id)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            }
        }
        sqlx::query(discussion_sql::CHANGE_TEXT)
            .bind(message_id)
            .bind(&new_text.text)
            .bind(stored_time(new_text.changed_at)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let message = read_message(&mut transaction, message_id).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(StoredWrite {
            answer: message,
            discussion_count: Some(discussion_count),
        })
    }

    async fn delete_message(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
    ) -> Result<StoredWrite<DeletedMessage>, AppError> {
        let user_id = level_check.user_id;
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        require_thread(&mut transaction, diagram_id, thread_id).await?;
        let message = require_message(&mut transaction, thread_id, message_id).await?;
        let needed_level = level_to_delete(is_by(message.author.as_ref(), user_id));
        check_level_for_write(
            &mut transaction,
            LevelCheck::new(user_id, needed_level),
            diagram_id,
        )
        .await?;
        let other_text_count = sqlx::query_scalar::<_, i64>(discussion_sql::COUNT_OTHER_TEXTS)
            .bind(thread_id)
            .bind(message_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let deleted = if other_text_count == 0 {
            change_row(&mut transaction, discussion_sql::DELETE_THREAD, thread_id).await?;
            DeletedMessage::GoneWithThread
        } else if message.number == 1 {
            change_row(
                &mut transaction,
                discussion_sql::DELETE_MENTIONS,
                message_id,
            )
            .await?;
            change_row(&mut transaction, discussion_sql::CLEAR_TEXT, message_id).await?;
            DeletedMessage::Emptied(StoredMessage {
                text: None,
                edited_at: None,
                mentions: Vec::new(),
                ..message
            })
        } else {
            sqlx::query(discussion_sql::PLACE_WITHOUT_MESSAGE)
                .bind(thread_id)
                .bind(message_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            change_row(&mut transaction, discussion_sql::DELETE_MESSAGE, message_id).await?;
            DeletedMessage::Gone
        };
        let discussion_count = raise_count(&mut transaction, diagram_id).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(StoredWrite {
            answer: deleted,
            discussion_count: Some(discussion_count),
        })
    }

    async fn delete_thread(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
    ) -> Result<StoredWrite<()>, AppError> {
        let user_id = level_check.user_id;
        // From here until the end an answer waits, so none comes in after the count below.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let (_, started_by) = find_known_thread(&mut transaction, thread_id)
            .await?
            .filter(|(known_diagram_id, _)| known_diagram_id == diagram_id)
            .ok_or_else(thread_not_found)?;
        let count_of_others =
            sqlx::query_scalar::<_, i64>(discussion_sql::COUNT_MESSAGES_OF_OTHERS)
                .bind(thread_id)
                .bind(user_id)
                .fetch_one(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        let is_own = started_by.as_deref() == Some(user_id) && count_of_others == 0;
        check_level_for_write(
            &mut transaction,
            LevelCheck::new(user_id, level_to_delete(is_own)),
            diagram_id,
        )
        .await?;
        change_row(&mut transaction, discussion_sql::DELETE_THREAD, thread_id).await?;
        let discussion_count = raise_count(&mut transaction, diagram_id).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(StoredWrite {
            answer: (),
            discussion_count: Some(discussion_count),
        })
    }

    async fn list_mentionable_people(
        &self,
        diagram_id: &str,
        user_id: &str,
    ) -> Result<Vec<Participant>, AppError> {
        let mut connection = self.pool.acquire().await.map_err(AppError::internal)?;
        let rows = read_mentionable_people(&mut connection, diagram_id, user_id).await?;
        Ok(people_by_name(rows))
    }

    async fn find_discussion_count(&self, diagram_id: &str) -> Result<i64, AppError> {
        sqlx::query_scalar::<_, i64>(discussion_sql::SELECT_COUNT)
            .bind(diagram_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?
            .ok_or_else(diagram_not_found)
    }

    async fn find_reading_position(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
    ) -> Result<ReadingPosition, AppError> {
        let user_id = level_check.user_id;
        let mut reader = self.pool.acquire().await.map_err(AppError::internal)?;
        let known_position = read_position(&mut reader, diagram_id, user_id).await?;
        drop(reader);
        if let Some(position) = known_position {
            return Ok(position);
        }
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        sqlx::query(discussion_sql::INSERT_FIRST_LOOK)
            .bind(diagram_id)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // Another first look may have been a moment faster, and then its mark is the one.
        let position = read_position(&mut transaction, diagram_id, user_id).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        position.ok_or_else(|| AppError::internal("the first look has just been stored"))
    }

    async fn list_threads(
        &self,
        diagram_id: &str,
        reader: Reader<'_>,
        filter: &ThreadFilter,
        place: PagePlace,
    ) -> Result<Vec<ListedThread>, AppError> {
        // One snapshot, so the texts and the people they mention belong together.
        let mut transaction = self
            .pool
            .begin_with("BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            .await
            .map_err(AppError::internal)?;
        let mut list = sqlx::query_as::<_, ListedThreadRow>(list_threads_statement(filter))
            .bind(diagram_id)
            .bind(reader.user_id)
            .bind(reader.read_before)
            .bind(place.before)
            .bind(place.most)
            .bind(filter.kind.has_pin());
        if let Some(object) = &filter.object {
            list = list.bind(object.kind()).bind(object.object_id());
        }
        let mut threads = list
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?
            .into_iter()
            .map(listed_thread)
            .collect::<Result<Vec<_>, AppError>>()?;
        if let Some((lowest_place, highest_place)) = places_with_mentions(&threads) {
            let rows = sqlx::query_as::<_, MentionRow>(discussion_sql::SELECT_MENTIONS_OF_LIST)
                .bind(diagram_id)
                .bind(lowest_place)
                .bind(highest_place)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            threads = with_first_mentions(threads, rows);
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(threads)
    }

    async fn find_thread(
        &self,
        diagram_id: &str,
        thread_id: &str,
        place: PagePlace,
    ) -> Result<Option<StoredThread>, AppError> {
        // One snapshot, so the status and the messages belong together.
        let mut transaction = self
            .pool
            .begin_with("BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            .await
            .map_err(AppError::internal)?;
        if !has_thread(&mut transaction, diagram_id, thread_id).await? {
            return Ok(None);
        }
        let messages = sqlx::query_as::<_, MessageRow>(discussion_sql::SELECT_MESSAGE_PAGE)
            .bind(thread_id)
            .bind(place.before)
            .bind(place.most)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?
            .into_iter()
            .map(stored_message)
            .collect::<Result<Vec<_>, AppError>>()?;
        let mention_rows = sqlx::query_as::<_, MentionRow>(discussion_sql::SELECT_MENTIONS_OF_PAGE)
            .bind(thread_id)
            .bind(place.before)
            .bind(place.most)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let messages = with_mentions(messages, mention_rows);
        let thread = read_thread(&mut transaction, thread_id, messages).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(Some(thread))
    }

    async fn count_threads(
        &self,
        diagram_id: &str,
        reader: Reader<'_>,
    ) -> Result<Vec<AnchorNumbers>, AppError> {
        sqlx::query_as::<_, AnchorNumbersRow>(discussion_sql::COUNT_THREADS)
            .bind(diagram_id)
            .bind(reader.user_id)
            .bind(reader.read_before)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?
            .into_iter()
            .map(anchor_numbers)
            .collect()
    }

    async fn list_pinned_threads(
        &self,
        diagram_id: &str,
        reader: Reader<'_>,
    ) -> Result<Vec<PinnedThread>, AppError> {
        sqlx::query_as::<_, PinnedThreadRow>(discussion_sql::LIST_PINNED_THREADS)
            .bind(diagram_id)
            .bind(reader.user_id)
            .bind(reader.read_before)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?
            .into_iter()
            .map(pinned_thread)
            .collect()
    }

    async fn mark_thread_read(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
    ) -> Result<Option<i64>, AppError> {
        let user_id = level_check.user_id;
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        require_thread(&mut transaction, diagram_id, thread_id).await?;
        let (_, _, number) = find_known_message(&mut transaction, message_id)
            .await?
            .filter(|(known_thread_id, _, _)| known_thread_id == thread_id)
            .ok_or_else(message_not_found)?;
        let marked = sqlx::query(discussion_sql::MARK_THREAD_READ)
            .bind(thread_id)
            .bind(user_id)
            .bind(number)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let marked_mentions = sqlx::query(discussion_sql::MARK_MENTIONS_READ)
            .bind(thread_id)
            .bind(user_id)
            .bind(number)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        let has_moved = marked.rows_affected() > 0 || marked_mentions.rows_affected() > 0;
        Ok(has_moved.then_some(number))
    }

    async fn mark_all_read(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        kind: ThreadKind,
        seen_count: i64,
    ) -> Result<bool, AppError> {
        let user_id = level_check.user_id;
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let marked = sqlx::query(mark_all_read_statement(kind))
            .bind(diagram_id)
            .bind(user_id)
            .bind(seen_count)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let marked_mentions = sqlx::query(discussion_sql::MARK_ALL_MENTIONS_READ)
            .bind(diagram_id)
            .bind(user_id)
            .bind(seen_count)
            .bind(kind.has_pin())
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(marked.rows_affected() > 0 || marked_mentions.rows_affected() > 0)
    }

    async fn find_new_mentions(
        &self,
        message_id: &str,
        stored_at_count: i64,
    ) -> Result<Vec<String>, AppError> {
        sqlx::query_scalar::<_, String>(discussion_sql::SELECT_NEW_MENTIONS)
            .bind(message_id)
            .bind(stored_at_count)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)
    }

    async fn find_participants(&self, thread_id: &str) -> Result<Vec<String>, AppError> {
        sqlx::query_scalar::<_, String>(discussion_sql::SELECT_PARTICIPANTS)
            .bind(thread_id)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)
    }

    async fn has_unread_mention(
        &self,
        message_id: &str,
        user_id: &str,
        stored_at_count: i64,
    ) -> Result<bool, AppError> {
        let mention_count = sqlx::query_scalar::<_, i64>(discussion_sql::COUNT_UNREAD_MENTION)
            .bind(message_id)
            .bind(user_id)
            .bind(stored_at_count)
            .fetch_one(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(mention_count > 0)
    }

    async fn claim_reply_mail(&self, message_id: &str, user_id: &str) -> Result<bool, AppError> {
        let stored = sqlx::query(discussion_sql::CLAIM_REPLY_MAIL)
            .bind(message_id)
            .bind(user_id)
            .execute(&self.pool)
            .await;
        is_reply_mail_claimed(stored.map(|stored| stored.rows_affected()))
    }

    async fn give_back_reply_mail(
        &self,
        thread_id: &str,
        user_id: &str,
        message_number: i64,
    ) -> Result<(), AppError> {
        sqlx::query(discussion_sql::GIVE_BACK_REPLY_MAIL)
            .bind(thread_id)
            .bind(user_id)
            .bind(message_number)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }
}

/// How far the person has read in the diagram, `None` before their first look.
async fn read_position(
    connection: &mut PgConnection,
    diagram_id: &str,
    user_id: &str,
) -> Result<Option<ReadingPosition>, AppError> {
    let (discussion_count, read_before, canvas_threads_read_before) =
        sqlx::query_as::<_, ReadingPositionRow>(discussion_sql::SELECT_READING_POSITION)
            .bind(diagram_id)
            .bind(user_id)
            .fetch_optional(connection)
            .await
            .map_err(AppError::internal)?
            .ok_or_else(diagram_not_found)?;
    let marks = read_before.zip(canvas_threads_read_before);
    Ok(marks.map(
        |(read_before, canvas_threads_read_before)| ReadingPosition {
            discussion_count,
            read_before,
            canvas_threads_read_before,
        },
    ))
}

async fn has_thread(
    connection: &mut PgConnection,
    diagram_id: &str,
    thread_id: &str,
) -> Result<bool, AppError> {
    let known_thread = find_known_thread(connection, thread_id).await?;
    Ok(known_thread.is_some_and(|(known_diagram_id, _)| known_diagram_id == diagram_id))
}

/// Refuses with `NotFound` when the diagram has no such thread.
async fn require_thread(
    connection: &mut PgConnection,
    diagram_id: &str,
    thread_id: &str,
) -> Result<(), AppError> {
    if has_thread(connection, diagram_id, thread_id).await? {
        Ok(())
    } else {
        Err(thread_not_found())
    }
}

async fn find_known_thread(
    connection: &mut PgConnection,
    thread_id: &str,
) -> Result<Option<KnownThreadRow>, AppError> {
    sqlx::query_as::<_, KnownThreadRow>(discussion_sql::SELECT_KNOWN_THREAD)
        .bind(thread_id)
        .fetch_optional(connection)
        .await
        .map_err(AppError::internal)
}

async fn find_known_message(
    connection: &mut PgConnection,
    message_id: &str,
) -> Result<Option<KnownMessageRow>, AppError> {
    sqlx::query_as::<_, KnownMessageRow>(discussion_sql::SELECT_KNOWN_MESSAGE)
        .bind(message_id)
        .fetch_optional(connection)
        .await
        .map_err(AppError::internal)
}

/// The message of the thread, `NotFound` when it has none with this id or a deleted one.
async fn require_message(
    connection: &mut PgConnection,
    thread_id: &str,
    message_id: &str,
) -> Result<StoredMessage, AppError> {
    find_known_message(connection, message_id)
        .await?
        .filter(|(known_thread_id, _, _)| known_thread_id == thread_id)
        .ok_or_else(message_not_found)?;
    let message = read_message(connection, message_id).await?;
    if message.text.is_none() {
        return Err(message_not_found());
    }
    Ok(message)
}

/// Runs a statement whose one value is the id of the thread or the message it is about.
async fn change_row(
    connection: &mut PgConnection,
    statement: &'static str,
    id: &str,
) -> Result<(), AppError> {
    sqlx::query(statement)
        .bind(id)
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    Ok(())
}

/// Counts one more write in the diagram's discussions and answers the new count.
async fn raise_count(connection: &mut PgConnection, diagram_id: &str) -> Result<i64, AppError> {
    sqlx::query_scalar::<_, i64>(discussion_sql::RAISE_COUNT)
        .bind(diagram_id)
        .fetch_one(connection)
        .await
        .map_err(AppError::internal)
}

async fn insert_message(
    connection: &mut PgConnection,
    thread_id: &str,
    number: i64,
    author_user_id: &str,
    new_message: &NewMessage,
    stored_at_count: i64,
) -> Result<(), AppError> {
    sqlx::query(discussion_sql::INSERT_MESSAGE)
        .bind(&new_message.id)
        .bind(thread_id)
        .bind(number)
        .bind(author_user_id)
        .bind(&new_message.text)
        .bind(stored_time(new_message.created_at)?)
        .bind(stored_at_count)
        .execute(&mut *connection)
        .await
        .map_err(insert_error)?;
    let mentioned_user_ids = new_mentions(&new_message.mentioned_user_ids, &[]);
    insert_mentions(
        connection,
        &new_message.id,
        &mentioned_user_ids,
        stored_at_count,
    )
    .await
}

/// Refuses with `MentionNotAllowed` when the person may not mention one of these. Whoever it is and
/// whyever, it reads the same (DS-09.3).
async fn judge_mentions(
    connection: &mut PgConnection,
    diagram_id: &str,
    user_id: &str,
    mentioned_user_ids: &[&str],
) -> Result<(), AppError> {
    if mentioned_user_ids.is_empty() {
        return Ok(());
    }
    let people = read_mentionable_people(connection, diagram_id, user_id).await?;
    check_mentions(mentioned_user_ids, &people)
}

async fn read_mentionable_people(
    connection: &mut PgConnection,
    diagram_id: &str,
    user_id: &str,
) -> Result<Vec<PersonRow>, AppError> {
    sqlx::query_as::<_, PersonRow>(discussion_sql::SELECT_MENTIONABLE_PEOPLE)
        .bind(diagram_id)
        .bind(user_id)
        .fetch_all(connection)
        .await
        .map_err(AppError::internal)
}

async fn insert_mentions(
    connection: &mut PgConnection,
    message_id: &str,
    mentioned_user_ids: &[&str],
    stored_at_count: i64,
) -> Result<(), AppError> {
    for user_id in mentioned_user_ids {
        sqlx::query(discussion_sql::INSERT_MENTION)
            .bind(message_id)
            .bind(*user_id)
            .bind(stored_at_count)
            .execute(&mut *connection)
            .await
            .map_err(mention_error)?;
    }
    Ok(())
}

/// The thread, which is there, with these messages of it.
async fn read_thread(
    connection: &mut PgConnection,
    thread_id: &str,
    messages: Vec<StoredMessage>,
) -> Result<StoredThread, AppError> {
    let row = sqlx::query_as::<_, ThreadRow>(discussion_sql::SELECT_THREAD)
        .bind(thread_id)
        .fetch_one(connection)
        .await
        .map_err(AppError::internal)?;
    stored_thread(row, messages)
}

async fn read_message(
    connection: &mut PgConnection,
    message_id: &str,
) -> Result<StoredMessage, AppError> {
    let row = sqlx::query_as::<_, MessageRow>(discussion_sql::SELECT_MESSAGE)
        .bind(message_id)
        .fetch_one(&mut *connection)
        .await
        .map_err(AppError::internal)?;
    let mention_rows = sqlx::query_as::<_, MentionRow>(discussion_sql::SELECT_MENTIONS)
        .bind(message_id)
        .fetch_all(connection)
        .await
        .map_err(AppError::internal)?;
    let mentions = mention_rows
        .into_iter()
        .map(|(_, id, name, avatar_id)| Participant {
            id,
            name,
            avatar_id,
        })
        .collect();
    Ok(StoredMessage {
        mentions,
        ..stored_message(row)?
    })
}

/// The objects of the diagram that have a thread, also those that the document lacks.
pub(super) async fn read_discussed_objects(
    connection: &mut PgConnection,
    diagram_id: &str,
) -> Result<HashSet<Anchor>, AppError> {
    sqlx::query_as::<_, (String, Option<String>)>(discussion_sql::SELECT_DISCUSSED_OBJECTS)
        .bind(diagram_id)
        .fetch_all(connection)
        .await
        .map_err(AppError::internal)?
        .into_iter()
        .map(|(anchor_kind, anchor_id)| stored_anchor(&anchor_kind, anchor_id))
        .collect()
}

/// Keeps the names of the objects that the transaction takes out of the diagram, for their threads
/// (DS-05.1), and the spots of the pins on them (DS-13.2). Most changes take nothing out and ask nothing.
pub(super) async fn keep_last_places(
    connection: &mut PgConnection,
    diagram_id: &str,
    removed_objects: &[NamedObject],
) -> Result<(), AppError> {
    if removed_objects.is_empty() {
        return Ok(());
    }
    let discussed_objects = read_discussed_objects(connection, diagram_id).await?;
    for removed in removed_objects {
        if !discussed_objects.contains(&removed.anchor) {
            continue;
        }
        let drawn_box = removed.drawn_box;
        sqlx::query(discussion_sql::KEEP_LAST_PLACE)
            .bind(diagram_id)
            .bind(removed.anchor.kind())
            .bind(removed.anchor.object_id())
            .bind(&removed.name)
            .bind(drawn_box.map(|drawn| drawn.x))
            .bind(drawn_box.map(|drawn| drawn.y))
            .bind(drawn_box.map(|drawn| drawn.width))
            .bind(drawn_box.map(|drawn| drawn.height))
            .execute(&mut *connection)
            .await
            .map_err(AppError::internal)?;
    }
    Ok(())
}
