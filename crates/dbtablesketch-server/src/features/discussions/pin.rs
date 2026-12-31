//! The place of a canvas thread, which a discussion does not have (DS-11.3, decision D36).

use std::borrow::Cow;

use dbtablesketch_core::geometry::FARTHEST_PLACE;
use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;

use super::anchor::Anchor;
use crate::error::FieldError;

const PIN_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("pin"),
    code: "pin_invalid",
    message: "Give x and y as numbers on the canvas.",
};

const PIN_ON_NOTE: FieldError = FieldError {
    field: Cow::Borrowed("pin"),
    code: "pin_on_note",
    message: "A pin is on a table, a group or the canvas, not on a note.",
};

const PIN_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("pin"),
    code: "pin_required",
    message: "Say where the pin of this thread is.",
};

const PIN_NOT_ALLOWED: FieldError = FieldError {
    field: Cow::Borrowed("pin"),
    code: "pin_not_allowed",
    message: "A discussion has no pin.",
};

/// A place of a pin: from the top left corner of its table or group, or from the canvas's zero.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct PinPlace {
    /// To the right.
    pub x: f64,
    /// Down.
    pub y: f64,
}

/// The pin of a request for a thread about this anchor, `None` when it has none. It is read from the
/// JSON as it was sent, so that a number that is too large for any place is this field's error too.
pub fn read_pin(
    given_pin: Option<&RawValue>,
    anchor: &Anchor,
) -> Result<Option<PinPlace>, FieldError> {
    let Some(given_pin) = given_pin else {
        return Ok(None);
    };
    let is_on_canvas = |place: f64| place.abs() <= FARTHEST_PLACE;
    let pin = serde_json::from_str::<PinPlace>(given_pin.get())
        .ok()
        .filter(|pin| is_on_canvas(pin.x) && is_on_canvas(pin.y))
        .ok_or(PIN_INVALID)?;
    if matches!(anchor, Anchor::Note { .. }) {
        return Err(PIN_ON_NOTE);
    }
    Ok(Some(pin))
}

/// Why a thread with this pin cannot get that one: a canvas thread keeps having a pin, and a discussion
/// never gets one.
pub fn pin_change_error(
    pin_before: Option<PinPlace>,
    new_pin: Option<PinPlace>,
) -> Option<FieldError> {
    match (pin_before, new_pin) {
        (Some(_), None) => Some(PIN_REQUIRED),
        (None, Some(_)) => Some(PIN_NOT_ALLOWED),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(json: &str, anchor: &Anchor) -> Result<Option<PinPlace>, &'static str> {
        let given_pin = RawValue::from_string(json.to_owned()).expect("the pin is JSON");
        read_pin(Some(&given_pin), anchor).map_err(|error| error.code)
    }

    // AC: DS-11.3
    #[test]
    fn ds_11_3_a_pin_is_two_numbers_on_the_canvas() {
        for (json, x, y) in [
            (r#"{ "x": 12.5, "y": -3 }"#, 12.5, -3.0),
            (r#"{ "x": 10000000, "y": -10000000 }"#, 1e7, -1e7),
        ] {
            assert_eq!(
                read(json, &Anchor::Diagram),
                Ok(Some(PinPlace { x, y })),
                "{json}"
            );
        }
        for json in [
            "7",
            "{}",
            r#"{ "x": 1 }"#,
            r#"{ "x": 1, "y": null }"#,
            r#"{ "x": "1", "y": 2 }"#,
            r#"{ "x": 1e999, "y": 2 }"#,
            r#"{ "x": 1, "y": 10000000.5 }"#,
            r#"{ "x": -10000001, "y": 2 }"#,
        ] {
            assert_eq!(read(json, &Anchor::Diagram), Err("pin_invalid"), "{json}");
        }
        assert_eq!(read_pin(None, &Anchor::Diagram), Ok(None));
    }

    // AC: DS-13.3
    #[test]
    fn ds_13_3_a_note_has_no_pin() {
        let note = Anchor::Note {
            id: "reminder".to_owned(),
        };
        assert_eq!(read(r#"{ "x": 1, "y": 2 }"#, &note), Err("pin_on_note"));
        assert_eq!(read_pin(None, &note), Ok(None));
    }
}
