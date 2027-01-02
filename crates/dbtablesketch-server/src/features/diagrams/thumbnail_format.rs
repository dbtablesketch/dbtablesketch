//! The two image formats a thumbnail can have (SV-06.13, SV-06.14): WebP, and PNG from browsers that
//! write no WebP, such as Safari. An upload is taken only when its first bytes are those of the
//! format it names, so the stored bytes alone say which one they are.

use super::service::is_content_type;

/// The first bytes of every PNG file.
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";

/// The format of a thumbnail's image.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ThumbnailFormat {
    /// What most browsers send, and the smaller one.
    WebP,
    /// What browsers that write no WebP send.
    Png,
}

impl ThumbnailFormat {
    /// The format an upload's content type names, `None` for any other.
    pub fn named_by(content_type: Option<&str>) -> Option<Self> {
        [Self::WebP, Self::Png]
            .into_iter()
            .find(|format| is_content_type(content_type, format.content_type()))
    }

    /// The format of a stored image. Everything without a PNG's first bytes is WebP: until PNG was
    /// taken, uploads were stored as WebP without a look at their bytes.
    pub fn of_stored(image: &[u8]) -> Self {
        if Self::Png.begins(image) {
            Self::Png
        } else {
            Self::WebP
        }
    }

    /// Whether the bytes begin as a file of this format does. The rest is never decoded.
    pub fn begins(self, image: &[u8]) -> bool {
        match self {
            Self::WebP => {
                image.starts_with(b"RIFF") && image.get(8..12) == Some(b"WEBP".as_slice())
            }
            Self::Png => image.starts_with(PNG_SIGNATURE),
        }
    }

    /// The content type it is uploaded and answered with.
    pub fn content_type(self) -> &'static str {
        match self {
            Self::WebP => "image/webp",
            Self::Png => "image/png",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::ThumbnailFormat;

    const WEBP_START: &[u8] = b"RIFF\x24\0\0\0WEBPVP8 ";
    const PNG_START: &[u8] = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR";

    // AC: SV-06.13
    #[test]
    fn a_format_is_named_by_its_content_type_and_known_by_its_first_bytes() {
        for (content_type, format, start, other_start) in [
            ("image/webp", ThumbnailFormat::WebP, WEBP_START, PNG_START),
            ("image/png", ThumbnailFormat::Png, PNG_START, WEBP_START),
        ] {
            assert_eq!(ThumbnailFormat::named_by(Some(content_type)), Some(format));
            assert!(format.begins(start), "{content_type}");
            assert!(!format.begins(other_start), "{content_type}");
            assert!(!format.begins(&start[..7]), "{content_type}, cut short");
            assert!(!format.begins(b""), "{content_type}, empty");
        }
        // A sound in the same container as WebP.
        assert!(!ThumbnailFormat::WebP.begins(b"RIFF\x24\0\0\0WAVEfmt "));
        assert_eq!(ThumbnailFormat::named_by(Some("image/jpeg")), None);
        assert_eq!(ThumbnailFormat::named_by(None), None);
    }

    // AC: SV-06.14
    #[test]
    fn a_stored_image_is_webp_unless_it_begins_as_a_png() {
        assert_eq!(ThumbnailFormat::of_stored(PNG_START), ThumbnailFormat::Png);
        for image in [WEBP_START, b"stored before the check", b""] {
            assert_eq!(ThumbnailFormat::of_stored(image), ThumbnailFormat::WebP);
        }
    }
}
