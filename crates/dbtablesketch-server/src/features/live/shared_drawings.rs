//! What people draw for each other while they present one diagram (RT-09): kept in memory while it is
//! shared, told to those who present, and stored nowhere.
//!
//! Like the people who are here it has a small lock of its own, which nobody holds while they wait for
//! anything. For each receiver it is noted what its editor has of each drawing. What is missing is
//! looked up when it is told, so nothing piles up for an editor that reads slowly, and it gets the
//! newest state (decision D5 of the plan follow-and-draw-together).

use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use axum::extract::ws::Utf8Bytes;
use tokio::sync::Notify;
use tokio::time::Instant;

use super::messages::{
    CanvasPoint, DrawingNewsOfPerson, DrawingRefusal, DrawingRefusalCode, DrawingStep, DrawnNews,
    DrawnStroke, LaserPlace, LaserWayPlace, MOST_LASER_PLACES, ServerMessage,
};
use super::outgoing_queue::LatestNews;

/// The most strokes that one connection may share, texts among them.
pub const MOST_STROKES: usize = 500;

/// The most points of one stroke.
pub const MOST_STROKE_POINTS: usize = 5_000;

/// The most characters of one text.
pub const MOST_TEXT_CHARACTERS: usize = 2_000;

/// The most memory that what one connection shares may take, counted with [`STROKE_BYTES`] and
/// [`POINT_BYTES`].
pub const MOST_DRAWING_BYTES: usize = 512 * 1024;

/// The longest `drawing` message. A longer stroke comes in several, with `add_points`.
pub const MOST_DRAWING_MESSAGE_BYTES: usize = 64 * 1024;

/// How many `drawing` messages a second one connection may send for long. An honest editor sends 10.
pub const DRAWING_MESSAGES_A_SECOND: u32 = 20;

/// How many may come at once: what an honest editor sent during 20 seconds in which the network stood
/// still.
pub const MOST_DRAWING_MESSAGES_AT_ONCE: u32 = 200;

/// What a stroke counts beside its points and its text.
pub const STROKE_BYTES: usize = 160;

/// What a point counts.
pub const POINT_BYTES: usize = size_of::<CanvasPoint>();

/// How much of the drawings one message tells, counted as in [`MOST_DRAWING_BYTES`]. The rest follows
/// in the next ones, so that no large drawing holds up a batch or the receiver's page.
const MOST_TOLD_BYTES: usize = 128 * 1024;

/// The drawings of one open diagram.
#[derive(Debug, Default)]
pub(super) struct SharedDrawings {
    list: Mutex<DrawingList>,
}

#[derive(Debug, Default)]
struct DrawingList {
    next_number: u64,
    entries: Vec<DrawingEntry>,
}

/// One connection: what it shares and what its editor has of the others.
#[derive(Debug)]
struct DrawingEntry {
    /// Its own for each time a connection joins.
    number: u64,
    connection_id: String,
    /// Its own drawings, while the toggle is on.
    shared: Option<SharedDrawing>,
    /// What its editor has of the others, while the person presents.
    received: Option<ReceivedDrawings>,
    allowance: MessageAllowance,
    /// Rings when there may be something to tell again.
    bell: Arc<Notify>,
}

/// What one connection shares.
#[derive(Debug)]
struct SharedDrawing {
    /// Its own for each time the toggle is turned on.
    number: u64,
    /// Grows with each change.
    version: u64,
    /// From the bottom to the top.
    strokes: Vec<SharedStroke>,
    laser: Option<LaserPlace>,
    /// The laser's newest places, the last one among them, for the editors that have the ones before.
    laser_way: VecDeque<LaserWayPlace>,
    /// How many places the laser has had, also those that `laser_way` has let go of.
    laser_place_count: usize,
    /// What the strokes count.
    bytes: usize,
    /// The time of the last message, on the clock of the editor that sent it.
    told_at: f64,
}

#[derive(Debug)]
struct SharedStroke {
    /// Its own for each time a stroke is put. Under one number points are only added, and all of them
    /// moved, and two strokes never change their order.
    number: u64,
    stroke: DrawnStroke,
    /// How far it was moved since it was put.
    moved: CanvasPoint,
    /// Points were refused, so later ones would leave a gap.
    has_ended: bool,
}

/// What an editor has of the others' drawings.
#[derive(Debug, Default)]
struct ReceivedDrawings {
    /// Whether it was told anything since the person began to present.
    has_first: bool,
    drawings: Vec<ReceivedDrawing>,
}

/// What an editor has of one drawing.
#[derive(Debug)]
struct ReceivedDrawing {
    /// The number of the drawing.
    number: u64,
    connection_id: String,
    /// The version it has all of; `None` while something is missing.
    version: Option<u64>,
    /// By their numbers.
    strokes: BTreeMap<u64, ReceivedStroke>,
    laser: Option<LaserPlace>,
    /// How many of the laser's places it was told, or need not be.
    laser_place_count: usize,
}

#[derive(Debug)]
struct ReceivedStroke {
    id: String,
    point_count: usize,
    moved: CanvasPoint,
}

/// How many messages may still come.
#[derive(Debug)]
struct MessageAllowance {
    left: f64,
    counted_at: Option<Instant>,
    /// Whether the last message was refused, which is told once and not for each.
    is_refusing: bool,
}

impl Default for MessageAllowance {
    fn default() -> Self {
        Self {
            left: f64::from(MOST_DRAWING_MESSAGES_AT_ONCE),
            counted_at: None,
            is_refusing: false,
        }
    }
}

impl MessageAllowance {
    /// Whether one more message may come now.
    fn take(&mut self, now: Instant) -> bool {
        if let Some(counted_at) = self.counted_at {
            let passed = now.saturating_duration_since(counted_at).as_secs_f64();
            self.left = (self.left + passed * f64::from(DRAWING_MESSAGES_A_SECOND))
                .min(f64::from(MOST_DRAWING_MESSAGES_AT_ONCE));
        }
        self.counted_at = Some(now);
        if self.left < 1.0 {
            return false;
        }
        self.left -= 1.0;
        true
    }
}

fn counted_bytes(stroke: &DrawnStroke) -> usize {
    let text_bytes = stroke.text.as_ref().map_or(0, String::len);
    STROKE_BYTES + text_bytes + stroke.points.len() * POINT_BYTES
}

impl SharedDrawing {
    fn new(number: u64) -> Self {
        Self {
            number,
            version: 0,
            strokes: Vec::new(),
            laser: None,
            laser_way: VecDeque::new(),
            laser_place_count: 0,
            bytes: 0,
            told_at: 0.0,
        }
    }

    fn place_of(&self, id: &str) -> Option<usize> {
        self.strokes
            .iter()
            .position(|shared| shared.stroke.id == id)
    }

    /// Puts a stroke, with this number, under the one with the id `before`.
    fn put(
        &mut self,
        number: u64,
        mut stroke: DrawnStroke,
        before: Option<&str>,
    ) -> Result<(), DrawingRefusalCode> {
        if stroke.points.len() > MOST_STROKE_POINTS {
            return Err(DrawingRefusalCode::StrokeTooLong);
        }
        let characters = stroke.text.as_ref().map_or(0, |text| text.chars().count());
        if characters > MOST_TEXT_CHARACTERS {
            return Err(DrawingRefusalCode::TextTooLong);
        }
        let old_place = self.place_of(&stroke.id);
        if old_place.is_none() && self.strokes.len() >= MOST_STROKES {
            return Err(DrawingRefusalCode::TooManyStrokes);
        }
        let old_bytes = old_place.map_or(0, |place| counted_bytes(&self.strokes[place].stroke));
        let bytes = self.bytes - old_bytes + counted_bytes(&stroke);
        if bytes > MOST_DRAWING_BYTES {
            return Err(DrawingRefusalCode::TooMuchDrawn);
        }
        if let Some(place) = old_place {
            self.strokes.remove(place);
        }
        stroke.points.shrink_to_fit();
        let place = before
            .and_then(|id| self.place_of(id))
            .unwrap_or(self.strokes.len());
        let shared = SharedStroke {
            number,
            stroke,
            moved: CanvasPoint { x: 0.0, y: 0.0 },
            has_ended: false,
        };
        self.strokes.insert(place, shared);
        self.bytes = bytes;
        self.version += 1;
        Ok(())
    }

    fn add_points(&mut self, id: &str, points: &[CanvasPoint]) -> Result<(), DrawingRefusalCode> {
        let Some(place) = self.place_of(id) else {
            return Ok(());
        };
        let shared = &mut self.strokes[place];
        if points.is_empty() || shared.has_ended {
            return Ok(());
        }
        let bytes = self.bytes + points.len() * POINT_BYTES;
        let refusal = if shared.stroke.points.len() + points.len() > MOST_STROKE_POINTS {
            Some(DrawingRefusalCode::StrokeTooLong)
        } else if bytes > MOST_DRAWING_BYTES {
            Some(DrawingRefusalCode::TooMuchDrawn)
        } else {
            None
        };
        if let Some(code) = refusal {
            shared.has_ended = true;
            return Err(code);
        }
        shared.stroke.points.extend_from_slice(points);
        self.bytes = bytes;
        self.version += 1;
        Ok(())
    }

    fn move_stroke(&mut self, id: &str, x: f64, y: f64) {
        let Some(place) = self.place_of(id) else {
            return;
        };
        let shared = &mut self.strokes[place];
        shared.moved.x += x;
        shared.moved.y += y;
        for point in &mut shared.stroke.points {
            point.x += x;
            point.y += y;
        }
        self.version += 1;
    }

    fn remove(&mut self, ids: &[String]) {
        let ids: HashSet<&str> = ids.iter().map(String::as_str).collect();
        let count_before = self.strokes.len();
        self.strokes
            .retain(|shared| !ids.contains(shared.stroke.id.as_str()));
        if self.strokes.len() == count_before {
            return;
        }
        self.bytes = self
            .strokes
            .iter()
            .map(|shared| counted_bytes(&shared.stroke))
            .sum();
        self.version += 1;
    }

    /// `way` has the places that the laser came by since the last one.
    fn set_laser(&mut self, laser: Option<LaserPlace>, way: Vec<LaserWayPlace>) {
        if self.laser == laser {
            return;
        }
        self.laser = laser;
        self.version += 1;
        let Some(LaserPlace { x, y, at, .. }) = laser else {
            self.laser_way.clear();
            return;
        };
        self.laser_place_count += way.len() + 1;
        self.laser_way.extend(way);
        self.laser_way.push_back(LaserWayPlace { x, y, at });
        let old_count = self.laser_way.len().saturating_sub(MOST_LASER_PLACES);
        self.laser_way.drain(..old_count);
    }

    /// The places before the newest one that an editor has not been told, which has had `told_count`.
    fn laser_way_after(&self, told_count: usize) -> Vec<LaserWayPlace> {
        let kept_count = self.laser_way.len();
        let missing_count = (self.laser_place_count - told_count).min(kept_count);
        self.laser_way
            .iter()
            .skip(kept_count - missing_count)
            .take(missing_count.saturating_sub(1))
            .copied()
            .collect()
    }
}

impl ReceivedDrawing {
    fn new(shared: &SharedDrawing, connection_id: &str) -> Self {
        Self {
            number: shared.number,
            connection_id: connection_id.to_owned(),
            version: None,
            strokes: BTreeMap::new(),
            laser: None,
            // Whoever comes later is told where the laser is, and not how it came there.
            laser_place_count: shared.laser_place_count.saturating_sub(1),
        }
    }

    /// The steps that make what the editor has into what is shared now, as far as `bytes_left` goes,
    /// and notes that it has them.
    fn catch_up(&mut self, shared: &SharedDrawing, bytes_left: &mut usize) -> Vec<DrawingStep> {
        let mut steps = Vec::new();
        let mut replaced = self.drop_missing(shared, &mut steps);

        // For each stroke the next one above it that the editor has at its place already. New ones that
        // go under it one after the other, from the bottom up, stand in their order.
        let mut next_known = None;
        let mut befores: Vec<Option<&str>> = Vec::with_capacity(shared.strokes.len());
        for current in shared.strokes.iter().rev() {
            befores.push(next_known);
            if self.strokes.contains_key(&current.number) {
                next_known = Some(current.stroke.id.as_str());
            }
        }

        let mut has_all = true;
        for (current, before) in shared.strokes.iter().zip(befores.into_iter().rev()) {
            let stroke = &current.stroke;
            if let Some(received) = self.strokes.get_mut(&current.number) {
                // Before the points, which are where the stroke is now.
                let x = current.moved.x - received.moved.x;
                let y = current.moved.y - received.moved.y;
                if x != 0.0 || y != 0.0 {
                    received.moved = current.moved;
                    let id = stroke.id.clone();
                    steps.push(DrawingStep::MoveStroke { id, x, y });
                }
                let missing_points = &stroke.points[received.point_count..];
                if missing_points.is_empty() {
                    continue;
                }
                let count = missing_points.len().min(*bytes_left / POINT_BYTES);
                if count > 0 {
                    received.point_count += count;
                    *bytes_left -= count * POINT_BYTES;
                    steps.push(DrawingStep::AddPoints {
                        id: stroke.id.clone(),
                        points: missing_points[..count].to_vec(),
                    });
                }
                if count < missing_points.len() {
                    has_all = false;
                    break;
                }
                continue;
            }
            if *bytes_left == 0 {
                has_all = false;
                break;
            }
            let fixed_bytes = counted_bytes(stroke) - stroke.points.len() * POINT_BYTES;
            *bytes_left = bytes_left.saturating_sub(fixed_bytes);
            // One at least, since a stroke has a point.
            let count = stroke.points.len().min((*bytes_left / POINT_BYTES).max(1));
            *bytes_left = bytes_left.saturating_sub(count * POINT_BYTES);
            if let Some(old_number) = replaced.remove(&stroke.id) {
                self.strokes.remove(&old_number);
            }
            let received = ReceivedStroke {
                id: stroke.id.clone(),
                point_count: count,
                moved: current.moved,
            };
            self.strokes.insert(current.number, received);
            steps.push(DrawingStep::PutStroke {
                stroke: DrawnStroke {
                    id: stroke.id.clone(),
                    tool: stroke.tool,
                    color: stroke.color,
                    width: stroke.width,
                    points: stroke.points[..count].to_vec(),
                    text: stroke.text.clone(),
                },
                before: before.map(str::to_owned),
            });
            if count < stroke.points.len() {
                has_all = false;
                break;
            }
        }

        if self.laser != shared.laser {
            self.laser = shared.laser;
            let laser = shared.laser;
            let way = shared.laser_way_after(self.laser_place_count);
            self.laser_place_count = shared.laser_place_count;
            steps.push(DrawingStep::Laser { laser, way });
        }
        self.version = has_all.then_some(shared.version);
        steps
    }

    /// Takes away the strokes that are gone. The ones that were put again stay until they are told, by
    /// id with the number that the editor has.
    fn drop_missing(
        &mut self,
        shared: &SharedDrawing,
        steps: &mut Vec<DrawingStep>,
    ) -> HashMap<String, u64> {
        let numbers: HashSet<u64> = shared.strokes.iter().map(|shared| shared.number).collect();
        let ids: HashSet<&str> = shared
            .strokes
            .iter()
            .map(|shared| shared.stroke.id.as_str())
            .collect();
        let mut replaced = HashMap::new();
        let mut removed_ids = Vec::new();
        self.strokes.retain(|number, received| {
            if numbers.contains(number) {
                return true;
            }
            if ids.contains(received.id.as_str()) {
                replaced.insert(received.id.clone(), *number);
                return true;
            }
            removed_ids.push(std::mem::take(&mut received.id));
            false
        });
        if !removed_ids.is_empty() {
            steps.push(DrawingStep::RemoveStrokes { ids: removed_ids });
        }
        replaced
    }
}

impl DrawingList {
    fn new_number(&mut self) -> u64 {
        let number = self.next_number;
        self.next_number += 1;
        number
    }

    fn place_of(&self, number: u64) -> Option<usize> {
        self.entries.iter().position(|entry| entry.number == number)
    }

    /// What the others share, with their connections, in the order of joining.
    fn shared_by_others(&self, number: u64) -> impl Iterator<Item = (&str, &SharedDrawing)> {
        self.entries
            .iter()
            .filter(move |entry| entry.number != number)
            .filter_map(|entry| Some((entry.connection_id.as_str(), entry.shared.as_ref()?)))
    }

    /// Tells the others who present that there may be something new.
    fn ring_for_others(&self, number: u64) {
        for entry in &self.entries {
            if entry.number != number && entry.received.is_some() {
                entry.bell.notify_one();
            }
        }
    }

    fn has_news(&self, number: u64) -> bool {
        let received = self
            .place_of(number)
            .and_then(|place| self.entries[place].received.as_ref());
        let Some(received) = received else {
            return false;
        };
        if !received.has_first {
            return true;
        }
        let mut known_count = 0;
        for (_, shared) in self.shared_by_others(number) {
            let known = received
                .drawings
                .iter()
                .find(|known| known.number == shared.number);
            match known {
                Some(known) if known.version == Some(shared.version) => known_count += 1,
                _ => return true,
            }
        }
        // Else one that the editor has is gone.
        known_count != received.drawings.len()
    }
}

/// What one message tells.
#[derive(Debug, PartialEq)]
struct ToldDrawings {
    is_first: bool,
    people: Vec<DrawingNewsOfPerson>,
    left: Vec<String>,
}

impl SharedDrawings {
    /// A place for a connection that has joined. It shares nothing and is told nothing until its person
    /// presents.
    pub(super) fn join(self: &Arc<Self>, connection_id: &str) -> DrawingPlace {
        let bell = Arc::new(Notify::new());
        let mut list = self.list();
        let number = list.new_number();
        list.entries.push(DrawingEntry {
            number,
            connection_id: connection_id.to_owned(),
            shared: None,
            received: None,
            allowance: MessageAllowance::default(),
            bell: bell.clone(),
        });
        drop(list);
        DrawingPlace {
            news: DrawingNews {
                drawings: self.clone(),
                number,
                bell,
            },
        }
    }

    fn list(&self) -> MutexGuard<'_, DrawingList> {
        self.list.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// A connection's place among those who draw and look on. Dropping it takes its drawings away.
#[derive(Debug)]
pub(super) struct DrawingPlace {
    news: DrawingNews,
}

impl DrawingPlace {
    /// What the others draw, for whoever writes to the editor.
    pub(super) fn news(&self) -> DrawingNews {
        self.news.clone()
    }

    /// Whoever begins to present is told all that is shared; whoever stops shares nothing any more and
    /// is told nothing.
    pub(super) fn set_presenting(&self, is_presenting: bool) {
        let number = self.news.number;
        let mut list = self.news.drawings.list();
        let Some(place) = list.place_of(number) else {
            return;
        };
        let entry = &mut list.entries[place];
        if is_presenting {
            if entry.received.is_none() {
                entry.received = Some(ReceivedDrawings::default());
                entry.bell.notify_one();
            }
            return;
        }
        entry.received = None;
        if entry.shared.take().is_some() {
            list.ring_for_others(number);
        }
    }

    /// Takes the steps of one message, each by itself, and answers with those that go over a bound.
    /// Whoever does not present or has the toggle off shares nothing, and a step about a stroke that is
    /// not there changes nothing: both can be on their way when the editor stops.
    pub(super) fn draw(&self, drawn: DrawnNews, now: Instant) -> Option<DrawingRefusal> {
        let number = self.news.number;
        let mut list = self.news.drawings.list();
        let place = list.place_of(number)?;
        let entry = &mut list.entries[place];
        if !entry.allowance.take(now) {
            let was_refusing = std::mem::replace(&mut entry.allowance.is_refusing, true);
            return (!was_refusing).then_some(DrawingRefusal {
                code: DrawingRefusalCode::TooManyMessages,
                stroke_ids: Vec::new(),
            });
        }
        entry.allowance.is_refusing = false;
        entry.received.as_ref()?;

        let state_of = |entry: &DrawingEntry| {
            let shared = entry.shared.as_ref();
            shared.map(|shared| (shared.number, shared.version))
        };
        let before = state_of(entry);
        let mut refusal: Option<DrawingRefusal> = None;
        for step in drawn.steps {
            let new_number = list.new_number();
            let Some((code, id)) = take_step(&mut list.entries[place].shared, step, new_number)
            else {
                continue;
            };
            let refusal = refusal.get_or_insert_with(|| DrawingRefusal {
                code,
                stroke_ids: Vec::new(),
            });
            if !refusal.stroke_ids.contains(&id) {
                refusal.stroke_ids.push(id);
            }
        }
        if let Some(shared) = &mut list.entries[place].shared {
            shared.told_at = drawn.at;
        }
        if state_of(&list.entries[place]) != before {
            list.ring_for_others(number);
        }
        refusal
    }
}

/// Takes one step, and answers why not and for which stroke. `new_number` is for what it makes.
fn take_step(
    drawing: &mut Option<SharedDrawing>,
    step: DrawingStep,
    new_number: u64,
) -> Option<(DrawingRefusalCode, String)> {
    if let DrawingStep::Sharing { is_on } = step {
        *drawing = is_on.then(|| SharedDrawing::new(new_number));
        return None;
    }
    let shared = drawing.as_mut()?;
    match step {
        DrawingStep::Sharing { .. } => None,
        DrawingStep::PutStroke { stroke, before } => {
            let id = stroke.id.clone();
            let put = shared.put(new_number, stroke, before.as_deref());
            put.err().map(|code| (code, id))
        }
        DrawingStep::AddPoints { id, points } => {
            let added = shared.add_points(&id, &points);
            added.err().map(|code| (code, id))
        }
        DrawingStep::MoveStroke { id, x, y } => {
            shared.move_stroke(&id, x, y);
            None
        }
        DrawingStep::RemoveStrokes { ids } => {
            shared.remove(&ids);
            None
        }
        DrawingStep::Laser { laser, way } => {
            shared.set_laser(laser, way);
            None
        }
    }
}

impl Drop for DrawingPlace {
    fn drop(&mut self) {
        let number = self.news.number;
        let mut list = self.news.drawings.list();
        let Some(place) = list.place_of(number) else {
            return;
        };
        let gone = list.entries.remove(place);
        if gone.shared.is_some() {
            list.ring_for_others(number);
        }
    }
}

/// What one editor has not been told of the others' drawings. There is none while its person does not
/// present, or once its place is given back.
#[derive(Clone, Debug)]
pub(super) struct DrawingNews {
    drawings: Arc<SharedDrawings>,
    number: u64,
    bell: Arc<Notify>,
}

impl LatestNews for DrawingNews {
    async fn wait(&self) {
        while !self.has_news() {
            self.bell.notified().await;
        }
    }

    fn take_text(&self) -> Option<Utf8Bytes> {
        // Written without the lock, which `take` gives back.
        let told = self.take()?;
        let message = ServerMessage::Drawings {
            is_first: told.is_first,
            people: &told.people,
            left: &told.left,
        };
        message.text().ok()
    }
}

impl DrawingNews {
    fn has_news(&self) -> bool {
        self.drawings.list().has_news(self.number)
    }

    /// What is new, as much as one message tells; `None` when nothing is.
    fn take(&self) -> Option<ToldDrawings> {
        let mut list = self.drawings.list();
        if !list.has_news(self.number) {
            return None;
        }
        let place = list.place_of(self.number)?;
        // Taken out meanwhile, since the others are read beside it.
        let mut received = list.entries[place].received.take()?;

        let numbers: HashSet<u64> = list
            .shared_by_others(self.number)
            .map(|(_, shared)| shared.number)
            .collect();
        let mut left = Vec::new();
        received.drawings.retain_mut(|known| {
            let is_there = numbers.contains(&known.number);
            if !is_there {
                left.push(std::mem::take(&mut known.connection_id));
            }
            is_there
        });

        let mut bytes_left = MOST_TOLD_BYTES;
        let mut people = Vec::new();
        for (connection_id, shared) in list.shared_by_others(self.number) {
            let known_place = received
                .drawings
                .iter()
                .position(|known| known.number == shared.number);
            let place = known_place.unwrap_or_else(|| {
                let new = ReceivedDrawing::new(shared, connection_id);
                received.drawings.push(new);
                received.drawings.len() - 1
            });
            let known = &mut received.drawings[place];
            if known.version == Some(shared.version) {
                continue;
            }
            let steps = known.catch_up(shared, &mut bytes_left);
            // One that only began to share is news too.
            if known_place.is_none() || !steps.is_empty() {
                people.push(DrawingNewsOfPerson {
                    connection_id: connection_id.to_owned(),
                    at: shared.told_at,
                    steps,
                });
            }
        }
        let is_first = !std::mem::replace(&mut received.has_first, true);
        list.entries[place].received = Some(received);
        let has_something = is_first || !people.is_empty() || !left.is_empty();
        has_something.then_some(ToldDrawings {
            is_first,
            people,
            left,
        })
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use futures_util::FutureExt;

    use super::super::messages::{DrawingColor, LaserSize, StrokeTool};
    use super::*;

    fn points(first: usize, count: usize) -> Vec<CanvasPoint> {
        (first..first + count)
            .map(|number| CanvasPoint {
                x: number as f64,
                y: -(number as f64),
            })
            .collect()
    }

    fn pen(id: &str, point_count: usize) -> DrawnStroke {
        DrawnStroke {
            id: id.to_owned(),
            tool: StrokeTool::Pen,
            color: DrawingColor::Red,
            width: 4.0,
            points: points(0, point_count),
            text: None,
        }
    }

    fn written(id: &str, text: String) -> DrawnStroke {
        DrawnStroke {
            tool: StrokeTool::Text,
            text: Some(text),
            ..pen(id, 1)
        }
    }

    fn put(stroke: DrawnStroke) -> DrawingStep {
        put_under(stroke, None)
    }

    fn put_under(stroke: DrawnStroke, before: Option<&str>) -> DrawingStep {
        DrawingStep::PutStroke {
            stroke,
            before: before.map(str::to_owned),
        }
    }

    fn add(id: &str, points: Vec<CanvasPoint>) -> DrawingStep {
        DrawingStep::AddPoints {
            id: id.to_owned(),
            points,
        }
    }

    fn move_by(id: &str, x: f64, y: f64) -> DrawingStep {
        DrawingStep::MoveStroke {
            id: id.to_owned(),
            x,
            y,
        }
    }

    fn remove(ids: &[&str]) -> DrawingStep {
        DrawingStep::RemoveStrokes {
            ids: ids.iter().map(|id| (*id).to_owned()).collect(),
        }
    }

    fn laser_at(x: f64) -> DrawingStep {
        laser_by(&[], x)
    }

    /// The laser at `x`, which has come by the places in `way`.
    fn laser_by(way: &[f64], x: f64) -> DrawingStep {
        DrawingStep::Laser {
            laser: Some(LaserPlace {
                x,
                y: 0.0,
                color: DrawingColor::Blue,
                size: LaserSize::Thick,
                at: x,
            }),
            way: way
                .iter()
                .map(|x| LaserWayPlace {
                    x: *x,
                    y: 0.0,
                    at: *x,
                })
                .collect(),
        }
    }

    const NO_LASER: DrawingStep = DrawingStep::Laser {
        laser: None,
        way: Vec::new(),
    };

    /// When Ada's editor says that it drew.
    const DRAWN_AT: f64 = 1500.0;

    fn drawn(steps: Vec<DrawingStep>) -> DrawnNews {
        DrawnNews {
            at: DRAWN_AT,
            steps,
        }
    }

    const START_SHARING: DrawingStep = DrawingStep::Sharing { is_on: true };
    const STOP_SHARING: DrawingStep = DrawingStep::Sharing { is_on: false };

    /// Draws with the clock far enough ahead that no message is one too many.
    fn draw(place: &DrawingPlace, steps: Vec<DrawingStep>) -> Option<DrawingRefusal> {
        let mut list = place.news.drawings.list();
        let own_place = list.place_of(place.news.number).expect("a place");
        list.entries[own_place].allowance = MessageAllowance::default();
        drop(list);
        place.draw(drawn(steps), Instant::now())
    }

    fn presenting(drawings: &Arc<SharedDrawings>, connection_id: &str) -> DrawingPlace {
        let place = drawings.join(connection_id);
        place.set_presenting(true);
        place
    }

    /// Two who present, of whom Ada shares and Grace has had her first message.
    fn ada_and_grace() -> (Arc<SharedDrawings>, DrawingPlace, DrawingPlace) {
        let drawings = Arc::new(SharedDrawings::default());
        let ada = presenting(&drawings, "Ada");
        let grace = presenting(&drawings, "Grace");
        assert_eq!(draw(&ada, vec![START_SHARING]), None);
        assert_eq!(grace.news().take(), Some(told(true, vec![], &[])));
        (drawings, ada, grace)
    }

    /// News of Ada with these steps.
    fn told(is_first: bool, steps: Vec<DrawingStep>, left: &[&str]) -> ToldDrawings {
        ToldDrawings {
            is_first,
            people: vec![DrawingNewsOfPerson {
                connection_id: "Ada".to_owned(),
                at: DRAWN_AT,
                steps,
            }],
            left: left.iter().map(|id| (*id).to_owned()).collect(),
        }
    }

    fn refusal(code: DrawingRefusalCode, ids: &[&str]) -> Option<DrawingRefusal> {
        Some(DrawingRefusal {
            code,
            stroke_ids: ids.iter().map(|id| (*id).to_owned()).collect(),
        })
    }

    /// An editor's copy of one drawing, made only of what it is told.
    #[derive(Debug, Default)]
    struct EditorCopy {
        strokes: Vec<DrawnStroke>,
        laser: Option<LaserPlace>,
    }

    impl EditorCopy {
        fn stroke(&mut self, id: &str) -> &mut DrawnStroke {
            let found = self.strokes.iter_mut().find(|stroke| stroke.id == id);
            found.expect("a step is about a stroke the editor has")
        }

        fn take(&mut self, steps: Vec<DrawingStep>) {
            for step in steps {
                match step {
                    DrawingStep::Sharing { .. } => panic!("the toggle is not passed on"),
                    DrawingStep::PutStroke { stroke, before } => {
                        self.strokes.retain(|other| other.id != stroke.id);
                        let place = before.map_or(self.strokes.len(), |id| {
                            let place = self.strokes.iter().position(|other| other.id == id);
                            place.expect("the one above is there")
                        });
                        self.strokes.insert(place, stroke);
                    }
                    DrawingStep::AddPoints { id, points } => {
                        self.stroke(&id).points.extend(points);
                    }
                    DrawingStep::MoveStroke { id, x, y } => {
                        for point in &mut self.stroke(&id).points {
                            point.x += x;
                            point.y += y;
                        }
                    }
                    DrawingStep::RemoveStrokes { ids } => {
                        for id in ids {
                            self.stroke(&id);
                            self.strokes.retain(|stroke| stroke.id != id);
                        }
                    }
                    DrawingStep::Laser { laser, .. } => self.laser = laser,
                }
            }
        }
    }

    /// What the connection shares now.
    fn shared_by(place: &DrawingPlace) -> (Vec<DrawnStroke>, Option<LaserPlace>) {
        let list = place.news.drawings.list();
        let own_place = list.place_of(place.news.number).expect("a place");
        let shared = list.entries[own_place].shared.as_ref().expect("a drawing");
        let strokes = shared.strokes.iter().map(|shared| shared.stroke.clone());
        (strokes.collect(), shared.laser)
    }

    // AC: RT-09.2
    #[test]
    fn rt_09_2_only_what_is_new_is_told_once_and_the_end_of_the_lasers_way() {
        let (_drawings, ada, grace) = ada_and_grace();
        assert_eq!(draw(&ada, vec![put(pen("a", 2))]), None);
        assert_eq!(
            draw(&ada, vec![add("a", points(2, 1)), laser_at(1.0)]),
            None
        );
        for x in 2..100 {
            assert_eq!(draw(&ada, vec![laser_at(f64::from(x))]), None);
        }
        let news = grace.news();
        // The newest places, as many as one message may have.
        let way: Vec<f64> = (68..99).map(f64::from).collect();
        let first = told(false, vec![put(pen("a", 3)), laser_by(&way, 99.0)], &[]);
        assert_eq!(news.take(), Some(first));
        assert_eq!(news.take(), None);

        // Points from the number the editor has, and all of them where the stroke is by then.
        draw(&ada, vec![add("a", points(3, 1)), move_by("a", 1.0, 2.0)]);
        draw(&ada, vec![move_by("a", 1.0, -1.0), laser_at(99.0)]);
        let moved_point = CanvasPoint { x: 5.0, y: -2.0 };
        let steps = vec![move_by("a", 2.0, 1.0), add("a", vec![moved_point])];
        assert_eq!(news.take(), Some(told(false, steps, &[])));

        // What came and went between two messages is no news, and nobody is told of themselves.
        draw(&ada, vec![put(pen("b", 1)), remove(&["b"])]);
        assert_eq!(news.take(), None);
        assert!(!news.has_news());
        assert_eq!(
            ada.news().take(),
            Some(ToldDrawings {
                is_first: true,
                people: vec![],
                left: vec![],
            })
        );
        assert_eq!(ada.news().take(), None);
    }

    // AC: RT-09.2
    #[test]
    fn rt_09_2_an_undo_brings_a_stroke_back_at_its_place() {
        let (_drawings, ada, grace) = ada_and_grace();
        let drawn = ["a", "b", "c"].map(|id| put(pen(id, 1))).to_vec();
        draw(&ada, drawn.clone());
        let news = grace.news();
        assert_eq!(news.take(), Some(told(false, drawn, &[])));
        draw(&ada, vec![remove(&["a", "b"])]);
        let gone = vec![remove(&["a", "b"])];
        assert_eq!(news.take(), Some(told(false, gone, &[])));
        let back = vec![
            put_under(pen("a", 1), Some("c")),
            put_under(pen("b", 1), Some("c")),
        ];
        draw(&ada, back.clone());
        assert_eq!(news.take(), Some(told(false, back, &[])));
    }

    // AC: RT-09.2
    #[test]
    fn rt_09_2_whoever_reads_now_and_then_has_the_same_drawing_in_the_end() {
        let (_drawings, ada, grace) = ada_and_grace();
        let news = grace.news();
        let mut copy = EditorCopy::default();
        // The same numbers in every run.
        let mut random: u64 = 20_261_231;
        let mut choose = |count: u64| {
            random = random
                .wrapping_mul(6_364_136_223_846_793_005)
                .wrapping_add(1_442_695_040_888_963_407);
            (random >> 33) % count
        };
        for _ in 0..5_000 {
            let id = format!("stroke-{}", choose(12));
            let other = format!("stroke-{}", choose(12));
            let step = match choose(6) {
                0 | 1 => {
                    // Now and then more than one message tells.
                    let count = if choose(20) == 0 { 4_000 } else { 3 };
                    put_under(pen(&id, count), (choose(2) == 0).then_some(other.as_str()))
                }
                2 => add(&id, points(3, 5)),
                3 => move_by(&id, choose(9) as f64, choose(9) as f64),
                4 => remove(&[&id, &other]),
                _ => laser_at(choose(9) as f64),
            };
            draw(&ada, vec![step]);
            if choose(4) == 0
                && let Some(told) = news.take()
            {
                for person in told.people {
                    copy.take(person.steps);
                }
            }
        }
        while let Some(told) = news.take() {
            for person in told.people {
                copy.take(person.steps);
            }
        }
        let (strokes, laser) = shared_by(&ada);
        assert!(copy.strokes == strokes, "the strokes differ");
        assert_eq!(copy.laser, laser);
    }

    // AC: RT-09.9
    #[test]
    fn rt_09_9_each_editor_is_told_the_lasers_way_from_where_it_has_it() {
        let (drawings, ada, grace) = ada_and_grace();
        let news = grace.news();
        draw(&ada, vec![laser_by(&[1.0, 2.0], 3.0)]);
        assert_eq!(
            news.take(),
            Some(told(false, vec![laser_by(&[1.0, 2.0], 3.0)], &[]))
        );
        draw(&ada, vec![laser_by(&[4.0], 5.0)]);
        draw(&ada, vec![laser_by(&[6.0], 7.0)]);
        let both = laser_by(&[4.0, 5.0, 6.0], 7.0);
        assert_eq!(news.take(), Some(told(false, vec![both], &[])));

        let mary = presenting(&drawings, "Mary");
        let only_the_newest = told(true, vec![laser_at(7.0)], &[]);
        assert_eq!(mary.news().take(), Some(only_the_newest));

        // What was before the laser went is not told with the next one.
        draw(&ada, vec![laser_at(8.0), NO_LASER, laser_at(9.0)]);
        assert_eq!(news.take(), Some(told(false, vec![laser_at(9.0)], &[])));
        draw(&ada, vec![NO_LASER]);
        assert_eq!(news.take(), Some(told(false, vec![NO_LASER], &[])));
    }

    // AC: RT-09.3
    #[test]
    fn rt_09_3_whoever_begins_to_present_is_told_all_and_nobody_else_anything() {
        let (drawings, ada, _grace) = ada_and_grace();
        draw(&ada, vec![put(pen("a", 2)), laser_at(1.0)]);
        let mary = drawings.join("Mary");
        assert_eq!(mary.news().take(), None);
        assert!(mary.news().wait().now_or_never().is_none());

        let all = || told(true, vec![put(pen("a", 2)), laser_at(1.0)], &[]);
        mary.set_presenting(true);
        assert!(mary.news().wait().now_or_never().is_some());
        assert_eq!(mary.news().take(), Some(all()));
        // The same again, as with each presence, begins nothing.
        mary.set_presenting(true);
        assert_eq!(mary.news().take(), None);
        mary.set_presenting(false);
        draw(&ada, vec![laser_at(2.0)]);
        assert_eq!(mary.news().take(), None);
        draw(&ada, vec![laser_at(1.0)]);
        mary.set_presenting(true);
        assert_eq!(mary.news().take(), Some(all()));
    }

    // AC: RT-09.3
    #[test]
    fn rt_09_3_the_toggle_the_end_of_presenting_and_leaving_take_the_drawings_away() {
        let (drawings, ada, grace) = ada_and_grace();
        let news = grace.news();
        let gone = |left: &str| ToldDrawings {
            is_first: false,
            people: vec![],
            left: vec![left.to_owned()],
        };
        draw(&ada, vec![put(pen("a", 1))]);
        assert!(news.take().is_some());
        draw(&ada, vec![STOP_SHARING]);
        assert_eq!(news.take(), Some(gone("Ada")));
        // Off and nothing is shared, and on again begins with nothing.
        draw(&ada, vec![put(pen("b", 1))]);
        assert_eq!(news.take(), None);
        draw(&ada, vec![START_SHARING, put(pen("c", 1))]);
        assert_eq!(news.take(), Some(told(false, vec![put(pen("c", 1))], &[])));
        draw(&ada, vec![START_SHARING]);
        assert_eq!(news.take(), Some(told(false, vec![], &["Ada"])));

        ada.set_presenting(false);
        assert_eq!(news.take(), Some(gone("Ada")));
        // Whoever does not present shares nothing, also after they present again.
        draw(&ada, vec![START_SHARING]);
        ada.set_presenting(true);
        draw(&ada, vec![put(pen("d", 1))]);
        assert_eq!(news.take(), None);

        draw(&ada, vec![START_SHARING]);
        assert!(news.take().is_some());
        assert!(news.wait().now_or_never().is_none());
        drop(ada);
        assert!(news.wait().now_or_never().is_some());
        assert_eq!(news.take(), Some(gone("Ada")));
        drop(grace);
        assert_eq!(news.take(), None);
        assert!(drawings.list().entries.is_empty());
    }

    // AC: RT-09.7
    #[test]
    fn rt_09_7_what_goes_over_a_bound_is_refused_and_the_rest_stays() {
        let (_drawings, ada, _grace) = ada_and_grace();
        let longest = pen("long", MOST_STROKE_POINTS);
        assert_eq!(draw(&ada, vec![put(longest)]), None);
        let longer = pen("longer", MOST_STROKE_POINTS + 1);
        assert_eq!(
            draw(&ada, vec![put(longer), put(pen("short", 1))]),
            refusal(DrawingRefusalCode::StrokeTooLong, &["longer"])
        );
        let one_more = || vec![add("long", points(0, 1))];
        assert_eq!(
            draw(&ada, one_more()),
            refusal(DrawingRefusalCode::StrokeTooLong, &["long"])
        );
        // The stroke has ended, which is told once.
        assert_eq!(draw(&ada, one_more()), None);
        let longest_text = "é".repeat(MOST_TEXT_CHARACTERS);
        assert_eq!(
            draw(&ada, vec![put(written("text", longest_text.clone()))]),
            None
        );
        let too_long = put(written("text", longest_text.clone() + "é"));
        assert_eq!(
            draw(&ada, vec![too_long]),
            refusal(DrawingRefusalCode::TextTooLong, &["text"])
        );
        let (strokes, _) = shared_by(&ada);
        let ids: Vec<&str> = strokes.iter().map(|stroke| stroke.id.as_str()).collect();
        assert_eq!(ids, ["long", "short", "text"]);
        assert_eq!(strokes[0].points.len(), MOST_STROKE_POINTS);
        assert_eq!(strokes[2].text, Some(longest_text));
    }

    // AC: RT-09.7
    #[test]
    fn rt_09_7_the_number_of_strokes_and_their_size_together_are_bounded() {
        let (_drawings, ada, _grace) = ada_and_grace();
        let all = (0..MOST_STROKES).map(|number| put(pen(&number.to_string(), 1)));
        assert_eq!(draw(&ada, all.collect()), None);
        assert_eq!(
            draw(&ada, vec![put(pen("new", 1)), put(pen("newer", 1))]),
            refusal(DrawingRefusalCode::TooManyStrokes, &["new", "newer"])
        );
        // One that is there can be put again, and one that goes makes room.
        assert_eq!(draw(&ada, vec![put(pen("0", 2))]), None);
        assert_eq!(draw(&ada, vec![remove(&["1"]), put(pen("new", 1))]), None);

        assert_eq!(draw(&ada, vec![START_SHARING]), None);
        let long_bytes = counted_bytes(&pen("0", MOST_STROKE_POINTS));
        let fitting_count = MOST_DRAWING_BYTES / long_bytes;
        for number in 0..fitting_count {
            let long = pen(&number.to_string(), MOST_STROKE_POINTS);
            assert_eq!(draw(&ada, vec![put(long)]), None);
        }
        let too_much = put(pen("more", MOST_STROKE_POINTS));
        assert_eq!(
            draw(&ada, vec![too_much.clone()]),
            refusal(DrawingRefusalCode::TooMuchDrawn, &["more"])
        );
        assert_eq!(draw(&ada, vec![put(pen("more", 1))]), None);
        assert_eq!(
            draw(&ada, vec![add("more", points(1, MOST_STROKE_POINTS - 1))]),
            refusal(DrawingRefusalCode::TooMuchDrawn, &["more"])
        );
        assert_eq!(draw(&ada, vec![remove(&["0"]), too_much]), None);
        let (strokes, _) = shared_by(&ada);
        let bytes: usize = strokes.iter().map(counted_bytes).sum();
        assert!(bytes <= MOST_DRAWING_BYTES, "{bytes}");
    }

    // AC: RT-09.7
    #[test]
    fn rt_09_7_a_burst_is_taken_and_more_than_20_messages_a_second_are_not() {
        let (_drawings, ada, _grace) = ada_and_grace();
        let start = Instant::now() + Duration::from_secs(60);
        for _ in 0..MOST_DRAWING_MESSAGES_AT_ONCE {
            assert_eq!(ada.draw(drawn(vec![laser_at(1.0)]), start), None);
        }
        let too_many = refusal(DrawingRefusalCode::TooManyMessages, &[]);
        assert_eq!(ada.draw(drawn(vec![laser_at(2.0)]), start), too_many);
        // Told once.
        assert_eq!(ada.draw(drawn(vec![laser_at(2.0)]), start), None);
        let (_, laser) = shared_by(&ada);
        assert_eq!(laser.map(|laser| laser.x), Some(1.0));

        let second_later = start + Duration::from_millis(1_001);
        for _ in 0..DRAWING_MESSAGES_A_SECOND {
            assert_eq!(ada.draw(drawn(vec![laser_at(3.0)]), second_later), None);
        }
        assert_eq!(ada.draw(drawn(vec![laser_at(4.0)]), second_later), too_many);
        let (_, laser) = shared_by(&ada);
        assert_eq!(laser.map(|laser| laser.x), Some(3.0));
    }

    // AC: RT-09.7
    #[test]
    fn rt_09_7_a_large_drawing_comes_in_several_messages() {
        let (drawings, ada, _grace) = ada_and_grace();
        let point_count = MOST_STROKE_POINTS * 6;
        let long = (0..6).map(|number| put(pen(&number.to_string(), MOST_STROKE_POINTS)));
        assert_eq!(draw(&ada, long.collect()), None);
        let late = presenting(&drawings, "Mary");
        let mut copy = EditorCopy::default();
        let mut message_count = 0;
        while let Some(told) = late.news().take() {
            assert_eq!(told.is_first, message_count == 0);
            message_count += 1;
            let before: usize = copy.strokes.iter().map(|stroke| stroke.points.len()).sum();
            for person in told.people {
                copy.take(person.steps);
            }
            let after: usize = copy.strokes.iter().map(|stroke| stroke.points.len()).sum();
            assert!(after > before);
            assert!((after - before) * POINT_BYTES <= MOST_TOLD_BYTES);
        }
        assert!(message_count >= (point_count * POINT_BYTES).div_ceil(MOST_TOLD_BYTES));
        assert!(copy.strokes == shared_by(&ada).0, "the strokes differ");
    }
}
