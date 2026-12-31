//! The size a JPEG says it has (AC-07.4), read from its markers alone: nothing here opens the picture.

/// What every JPEG starts with: the marker "start of image".
const START_OF_IMAGE: [u8; 2] = [0xff, 0xd8];

/// What every whole JPEG ends with: the marker "end of image".
const END_OF_IMAGE: [u8; 2] = [0xff, 0xd9];

/// The frames that browsers write and show: baseline and progressive.
const BASELINE_FRAME: u8 = 0xc0;
const PROGRESSIVE_FRAME: u8 = 0xc2;

/// The marker before the picture's own data.
const START_OF_SCAN: u8 = 0xda;

/// The width and height of a picture in pixels.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct JpegSize {
    /// The width.
    pub width: u16,
    /// The height.
    pub height: u16,
}

/// The size in the frame header of a baseline or progressive JPEG. `None` for anything else: another
/// format, another kind of JPEG, one with no frame or two before its data, and one that is cut short.
pub fn jpeg_size(bytes: &[u8]) -> Option<JpegSize> {
    let mut rest = bytes
        .strip_prefix(&START_OF_IMAGE)?
        .strip_suffix(&END_OF_IMAGE)?;
    let mut size = None;
    loop {
        let (marker, after_marker) = split_marker(rest)?;
        let (segment, after_segment) = split_segment(after_marker)?;
        match marker {
            BASELINE_FRAME | PROGRESSIVE_FRAME if size.is_none() => {
                size = Some(frame_size(segment)?);
            }
            START_OF_SCAN => return size,
            _ if is_segment_to_skip(marker) => {}
            _ => return None,
        }
        rest = after_segment;
    }
}

/// The marker the bytes start with, after any number of fill bytes, and what follows it.
fn split_marker(bytes: &[u8]) -> Option<(u8, &[u8])> {
    let after_prefix = bytes.strip_prefix(&[0xff])?;
    let fill_byte_count = after_prefix
        .iter()
        .take_while(|byte| **byte == 0xff)
        .count();
    let (marker, rest) = after_prefix.get(fill_byte_count..)?.split_first()?;
    Some((*marker, rest))
}

/// The content of the segment the bytes start with, whose length counts its own two bytes, and what
/// follows it.
fn split_segment(bytes: &[u8]) -> Option<(&[u8], &[u8])> {
    let (length_bytes, rest) = bytes.split_first_chunk::<2>()?;
    let content_length = usize::from(u16::from_be_bytes(*length_bytes)).checked_sub(2)?;
    rest.split_at_checked(content_length)
}

/// The size in a frame header: a byte of precision, the height, the width, then three bytes for each of
/// its components.
fn frame_size(segment: &[u8]) -> Option<JpegSize> {
    let (header, components) = segment.split_first_chunk::<6>()?;
    let [
        _precision,
        height_high,
        height_low,
        width_high,
        width_low,
        component_count,
    ] = *header;
    let is_whole = component_count > 0 && components.len() == usize::from(component_count) * 3;
    is_whole.then(|| JpegSize {
        width: u16::from_be_bytes([width_high, width_low]),
        height: u16::from_be_bytes([height_high, height_low]),
    })
}

/// Whether a segment may stand before the picture's data and says nothing about its size: the tables
/// (`DHT`, `DQT`, `DRI`), the application's own segments and comments.
fn is_segment_to_skip(marker: u8) -> bool {
    matches!(marker, 0xc4 | 0xdb | 0xdd | 0xe0..=0xef | 0xfe)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A segment with its marker and length.
    fn segment(marker: u8, content: &[u8]) -> Vec<u8> {
        let length = u16::try_from(content.len() + 2).expect("the segment is short");
        [&[0xff, marker], length.to_be_bytes().as_slice(), content].concat()
    }

    /// A frame header of three components.
    fn frame(marker: u8, width: u16, height: u16) -> Vec<u8> {
        let [height_high, height_low] = height.to_be_bytes();
        let [width_high, width_low] = width.to_be_bytes();
        let content = [
            8,
            height_high,
            height_low,
            width_high,
            width_low,
            3,
            1,
            0x22,
            0,
            2,
            0x11,
            1,
            3,
            0x11,
            1,
        ];
        segment(marker, &content)
    }

    /// The start of the picture's data and a little of it.
    fn scan() -> Vec<u8> {
        let header = segment(START_OF_SCAN, &[3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0]);
        [header, vec![0x12, 0x34, 0xff, 0, 0x56]].concat()
    }

    fn jpeg(segments: &[Vec<u8>]) -> Vec<u8> {
        [
            START_OF_IMAGE.to_vec(),
            segments.concat(),
            END_OF_IMAGE.to_vec(),
        ]
        .concat()
    }

    fn usual_jpeg(frame_marker: u8) -> Vec<u8> {
        jpeg(&[
            segment(0xe0, b"JFIF\0\x01\x01\0\0\x01\0\x01\0\0"),
            segment(0xdb, &[1; 65]),
            frame(frame_marker, 256, 255),
            segment(0xc4, &[2; 28]),
            scan(),
        ])
    }

    // AC: AC-07.4
    #[test]
    fn ac_07_4_the_size_of_a_baseline_and_a_progressive_jpeg_is_read() {
        let size = Some(JpegSize {
            width: 256,
            height: 255,
        });
        assert_eq!(jpeg_size(&usual_jpeg(BASELINE_FRAME)), size);
        assert_eq!(jpeg_size(&usual_jpeg(PROGRESSIVE_FRAME)), size);

        let with_fill_bytes = jpeg(&[vec![0xff; 3], frame(BASELINE_FRAME, 256, 255), scan()]);
        assert_eq!(jpeg_size(&with_fill_bytes), size, "with fill bytes");
    }

    // AC: AC-07.4
    #[test]
    fn ac_07_4_a_size_inside_another_segment_is_not_the_pictures() {
        let bytes = jpeg(&[
            segment(0xe1, &frame(BASELINE_FRAME, 256, 256)),
            frame(BASELINE_FRAME, 4_000, 3_000),
            scan(),
        ]);
        assert_eq!(
            jpeg_size(&bytes),
            Some(JpegSize {
                width: 4_000,
                height: 3_000,
            })
        );
    }

    // AC: AC-07.4
    #[test]
    fn ac_07_4_a_jpeg_cut_short_anywhere_has_no_size() {
        let whole = usual_jpeg(BASELINE_FRAME);
        for length in 0..whole.len() {
            assert_eq!(jpeg_size(&whole[..length]), None, "{length} bytes");
            // Cut inside and closed again: only the picture's data can be missing then.
            let closed_again = [&whole[..length], &END_OF_IMAGE].concat();
            let scan_start = whole.len() - END_OF_IMAGE.len() - scan().len();
            if length <= scan_start {
                assert_eq!(jpeg_size(&closed_again), None, "{length} bytes, closed");
            }
        }
    }

    // AC: AC-07.4
    #[test]
    fn ac_07_4_wrong_and_hostile_files_have_no_size() {
        let good_frame = frame(BASELINE_FRAME, 256, 256);
        let cases: [(&str, Vec<u8>); 12] = [
            ("a PNG", b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec()),
            ("a page", b"<svg onload=\"alert(1)\"></svg>".to_vec()),
            ("only fill bytes", jpeg(&[vec![0xff; 70_000]])),
            ("no segment", jpeg(&[])),
            ("no frame", jpeg(&[segment(0xdb, &[1; 65]), scan()])),
            ("no data", jpeg(std::slice::from_ref(&good_frame))),
            (
                "two frames",
                jpeg(&[good_frame.clone(), good_frame.clone(), scan()]),
            ),
            ("a lossless frame", jpeg(&[frame(0xc3, 256, 256), scan()])),
            (
                "a length below its own two bytes",
                jpeg(&[vec![0xff, 0xe0, 0, 1], good_frame.clone(), scan()]),
            ),
            (
                "a length past the end",
                jpeg(&[vec![0xff, 0xe0, 0xff, 0xff], good_frame.clone(), scan()]),
            ),
            (
                "a frame without its components",
                jpeg(&[segment(BASELINE_FRAME, &[8, 1, 0, 1, 0, 255]), scan()]),
            ),
            (
                "a page behind the picture",
                [usual_jpeg(BASELINE_FRAME), b"<script>".to_vec()].concat(),
            ),
        ];
        for (name, bytes) in cases {
            assert_eq!(jpeg_size(&bytes), None, "{name}");
        }
    }
}
