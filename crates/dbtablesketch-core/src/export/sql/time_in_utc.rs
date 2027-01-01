//! A time with an offset in UTC without it (`time-in-utc.ts`). PostgreSQL writes
//! `2026-02-03 10:15:00+00`, MySQL reads an offset only as `+00:00` and brings the time to the
//! session's zone, and MariaDB reads none.

/// The number `length` digits at the start of `text` stand for, with the text after them.
fn read_digits(text: &str, length: usize) -> Option<(i32, &str)> {
    let (digits, rest) = text.split_at_checked(length)?;
    if !digits.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    Some((digits.parse().ok()?, rest))
}

/// The seconds at the start of `text` (`:30`, `:30.25` or nothing), with the text after them.
fn read_seconds(text: &str) -> Option<(&str, &str)> {
    let Some(after_colon) = text.strip_prefix(':') else {
        return Some(("", text));
    };
    let (_, after_seconds) = read_digits(after_colon, 2)?;
    let rest = match after_seconds.strip_prefix('.') {
        Some(fraction) => {
            let after_fraction = fraction.trim_start_matches(|digit: char| digit.is_ascii_digit());
            if after_fraction.len() == fraction.len() {
                return None;
            }
            after_fraction
        }
        None => after_seconds,
    };
    Some((&text[..text.len() - rest.len()], rest))
}

/// The minutes an offset is ahead of UTC: `Z`, `+05`, `+0530` or `+05:30`.
fn read_offset(text: &str) -> Option<i32> {
    if text.eq_ignore_ascii_case("z") {
        return Some(0);
    }
    let (sign, digits) = match text.strip_prefix('-') {
        Some(digits) => (-1, digits),
        None => (1, text.strip_prefix('+')?),
    };
    let (hours, rest) = read_digits(digits, 2)?;
    let minutes = if rest.is_empty() {
        0
    } else {
        let (minutes, rest) = read_digits(rest.strip_prefix(':').unwrap_or(rest), 2)?;
        if !rest.is_empty() {
            return None;
        }
        minutes
    };
    (hours < 24 && minutes < 60).then_some(sign * (hours * 60 + minutes))
}

fn days_in_month(year: i32, month: i32) -> i32 {
    match month {
        2 if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

fn converted(text: &str) -> Option<String> {
    let (mut year, rest) = read_digits(text, 4)?;
    let (mut month, rest) = read_digits(rest.strip_prefix('-')?, 2)?;
    let (mut day, rest) = read_digits(rest.strip_prefix('-')?, 2)?;
    let (hour, rest) = read_digits(rest.strip_prefix([' ', 'T'])?, 2)?;
    let (minute, rest) = read_digits(rest.strip_prefix(':')?, 2)?;
    let (seconds, rest) = read_seconds(rest)?;
    let offset = read_offset(rest.strip_prefix(' ').unwrap_or(rest))?;
    let is_time = year >= 1000
        && (1..=12).contains(&month)
        && (1..=days_in_month(year, month)).contains(&day)
        && hour < 24
        && minute < 60;
    if !is_time {
        return None;
    }
    // An offset is less than a day, so the date moves by one day at most.
    let minutes = hour * 60 + minute - offset;
    let minutes_of_day = minutes.rem_euclid(24 * 60);
    day += minutes.div_euclid(24 * 60);
    if day == 0 {
        month -= 1;
        if month == 0 {
            year -= 1;
            month = 12;
        }
        day = days_in_month(year, month);
    } else if day > days_in_month(year, month) {
        day = 1;
        month += 1;
        if month == 13 {
            year += 1;
            month = 1;
        }
    }
    Some(format!(
        "{year}-{month:02}-{day:02} {:02}:{:02}{seconds}",
        minutes_of_day / 60,
        minutes_of_day % 60
    ))
}

/// The time in UTC, its seconds as they were, or the text itself when it is no time with an offset.
pub(super) fn time_in_utc(text: &str) -> String {
    converted(text).unwrap_or_else(|| text.to_owned())
}

#[cfg(test)]
mod tests {
    use super::time_in_utc;

    /// The cases of `time-in-utc.test.ts`.
    // AC: EX-02.2
    #[test]
    fn a_time_with_an_offset_is_written_in_utc() {
        for (text, written) in [
            ("2026-02-03 10:15:00+00", "2026-02-03 10:15:00"),
            ("2026-02-03T10:15:00.250Z", "2026-02-03 10:15:00.250"),
            ("2026-02-03 10:15+05:30", "2026-02-03 04:45"),
            ("2026-03-01 01:00:00 +0200", "2026-02-28 23:00:00"),
            ("2028-02-28 23:30:00-01", "2028-02-29 00:30:00"),
            ("2026-01-01 00:00:00+01", "2025-12-31 23:00:00"),
            ("2026-12-31 20:00:00-08:00", "2027-01-01 04:00:00"),
            ("2026-02-03 10:15:00", "2026-02-03 10:15:00"),
            ("2026-02-03", "2026-02-03"),
            ("2026-02-30 10:15:00+00", "2026-02-30 10:15:00+00"),
            ("2026-13-01 10:15:00+00", "2026-13-01 10:15:00+00"),
            ("2026-02-03 24:00:00+00", "2026-02-03 24:00:00+00"),
            ("2026-02-03 10:15:00.+00", "2026-02-03 10:15:00.+00"),
            ("2026-02-03 10:15:00+24", "2026-02-03 10:15:00+24"),
            (
                "2026-02-03 10:15:00+05:30:15",
                "2026-02-03 10:15:00+05:30:15",
            ),
            ("0999-02-03 10:15:00+00", "0999-02-03 10:15:00+00"),
            ("tomorrow é", "tomorrow é"),
        ] {
            assert_eq!(time_in_utc(text), written, "{text}");
        }
    }
}
