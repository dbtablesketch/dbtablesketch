//! Reads the data of server-sent events from the pieces a connection gives, which may end anywhere,
//! also inside a character. Comments, names and ids of events are left out.

/// The largest event taken: far above the longest answer in one piece.
const MAX_EVENT_BYTES: usize = 4 * 1024 * 1024;

/// The mark some servers write before the first event.
const BYTE_ORDER_MARK: &[u8] = "\u{feff}".as_bytes();

/// An event larger than [`MAX_EVENT_BYTES`].
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct EventTooLarge;

/// What was read of a stream and is not a whole event yet.
#[derive(Default)]
pub struct EventStreamReader {
    /// The line that has no end yet.
    line: Vec<u8>,
    /// The data lines of the event that has no end yet.
    data: Option<String>,
    has_read_a_line: bool,
    /// Whether the last byte was a carriage return, so that a line feed belongs to it.
    is_after_carriage_return: bool,
}

impl EventStreamReader {
    /// Takes the next bytes and answers the data of each event they complete.
    pub fn read(&mut self, bytes: &[u8]) -> Result<Vec<String>, EventTooLarge> {
        let mut events = Vec::new();
        for &byte in bytes {
            let ends_a_carriage_return = self.is_after_carriage_return && byte == b'\n';
            self.is_after_carriage_return = byte == b'\r';
            if ends_a_carriage_return {
                continue;
            }
            if matches!(byte, b'\r' | b'\n') {
                events.extend(self.end_line());
                continue;
            }
            self.line.push(byte);
            if self.line.len() + self.data.as_ref().map_or(0, String::len) > MAX_EVENT_BYTES {
                return Err(EventTooLarge);
            }
        }
        Ok(events)
    }

    /// The last event, for a server that leaves out the empty line after it. A line without an end is
    /// lost, since nobody knows whether it is whole.
    pub fn finish(&mut self) -> Option<String> {
        self.data.take()
    }

    /// Takes the line that ended, and answers the event when it is the empty line after one.
    fn end_line(&mut self) -> Option<String> {
        let line = std::mem::take(&mut self.line);
        let line = if self.has_read_a_line {
            line.as_slice()
        } else {
            line.strip_prefix(BYTE_ORDER_MARK).unwrap_or(&line)
        };
        self.has_read_a_line = true;
        if line.is_empty() {
            return self.data.take();
        }
        let line = String::from_utf8_lossy(line);
        let (field, value) = line.split_once(':').unwrap_or((&line, ""));
        if field == "data" {
            let value = value.strip_prefix(' ').unwrap_or(value);
            match &mut self.data {
                Some(data) => {
                    data.push('\n');
                    data.push_str(value);
                }
                None => self.data = Some(value.to_owned()),
            }
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The events of the pieces, with the one that `finish` gives.
    fn events_of(pieces: &[&[u8]]) -> Vec<String> {
        let mut reader = EventStreamReader::default();
        let mut events = Vec::new();
        for piece in pieces {
            events.extend(reader.read(piece).expect("small events"));
        }
        events.extend(reader.finish());
        events
    }

    // AC: AI-11.9
    #[test]
    fn ai_11_9_an_event_is_the_same_wherever_its_pieces_end() {
        let text = "\u{feff}data: caf\u{e9} \u{1f5c2}\r\n\r\n: a comment\n\nevent: ping\nid: 7\ndata:{}\n\ndata: a\rdata: b\r\r";
        let expected = ["caf\u{e9} \u{1f5c2}", "{}", "a\nb"];

        assert_eq!(events_of(&[text.as_bytes()]), expected);
        for cut in 0..=text.len() {
            let (start, end) = text.as_bytes().split_at(cut);
            assert_eq!(events_of(&[start, end]), expected, "cut at byte {cut}");
        }
        let single_bytes: Vec<&[u8]> = text.as_bytes().chunks(1).collect();
        assert_eq!(events_of(&single_bytes), expected);
    }

    // AC: AI-11.9
    #[test]
    fn ai_11_9_only_a_line_without_an_end_is_lost() {
        assert_eq!(events_of(&[b"data: whole\n"]), ["whole"]);
        assert_eq!(events_of(&[b"data: whole\n\ndata: ha"]), ["whole"]);
        assert!(events_of(&[b": only a comment\n\nretry: 10\n\n"]).is_empty());
    }

    // AC: AI-11.9
    #[test]
    fn ai_11_9_an_event_has_a_largest_size() {
        let half = vec![b'a'; MAX_EVENT_BYTES / 2];
        let mut in_one_line = EventStreamReader::default();
        assert_eq!(in_one_line.read(b"data: "), Ok(Vec::new()));
        assert_eq!(in_one_line.read(&half), Ok(Vec::new()));
        assert_eq!(in_one_line.read(&half), Err(EventTooLarge));

        let mut in_two_lines = EventStreamReader::default();
        for piece in [b"data: ".as_slice(), &half, b"\ndata: "] {
            assert_eq!(in_two_lines.read(piece), Ok(Vec::new()));
        }
        assert_eq!(in_two_lines.read(&half), Err(EventTooLarge));
    }
}
