//! The instance key (D25): the 32 bytes that encrypt the secrets an admin enters on a page, so a
//! copy of the database alone gives none away, and that sign the links to turn mails off. It comes from
//! `DBTABLESKETCH_SECRET_KEY`, else from the file `secret.key` in the data folder, which the first
//! start makes. No message holds the key.

use std::fmt;
use std::fs::{File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::LazyLock;
use std::time::Duration;

use ring::aead::{Aad, CHACHA20_POLY1305, LessSafeKey, NONCE_LEN, Nonce, UnboundKey};
use ring::hmac;

/// The key's file in the data folder.
pub const INSTANCE_KEY_FILE: &str = "secret.key";

/// The key's length in bytes.
const KEY_BYTES: usize = 32;

/// How often, and how far apart, a start reads a key file that another start has made and not
/// written yet.
const EMPTY_FILE_READS: u32 = 20;
const EMPTY_FILE_READ_PAUSE: Duration = Duration::from_millis(50);

/// The key of a process whose state was given none: random, so what it encrypts is unreadable after
/// a restart.
static PROCESS_KEY: LazyLock<InstanceKey> =
    LazyLock::new(|| InstanceKey::generate().expect("the operating system gives random bytes"));

/// The key that encrypts the instance's secrets.
#[derive(Clone, PartialEq, Eq)]
pub struct InstanceKey([u8; KEY_BYTES]);

impl fmt::Debug for InstanceKey {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("InstanceKey([hidden])")
    }
}

/// Why something could not be encrypted.
#[derive(Debug, thiserror::Error)]
pub enum EncryptionError {
    /// The operating system gave no random bytes for the nonce.
    #[error("the operating system gave no random bytes")]
    NoRandomBytes,
    /// The cipher refused the text.
    #[error("the cipher refused the text")]
    Refused,
}

/// Why there is no instance key from the data folder.
#[derive(Debug, thiserror::Error)]
pub enum InstanceKeyError {
    /// The file is there and does not hold a key.
    #[error(
        "{} does not hold an instance key, 64 hexadecimal characters: put the right file back, or \
         delete it to have a new key made and enter the instance's passwords again",
        path.display()
    )]
    Invalid {
        /// The key's file.
        path: PathBuf,
    },
    /// The file is there and cannot be read.
    #[error("{} cannot be read: {source}", path.display())]
    Read {
        /// The key's file.
        path: PathBuf,
        /// What the operating system said.
        source: io::Error,
    },
    /// The file is missing and cannot be made.
    #[error("{} cannot be made: {source}", path.display())]
    Create {
        /// The key's file.
        path: PathBuf,
        /// What the operating system said.
        source: io::Error,
    },
}

impl InstanceKey {
    /// A new random key.
    pub fn generate() -> Result<Self, EncryptionError> {
        let mut bytes = [0; KEY_BYTES];
        getrandom::fill(&mut bytes).map_err(|_| EncryptionError::NoRandomBytes)?;
        Ok(Self(bytes))
    }

    /// One random key for the whole process, for a state that was given none.
    pub fn of_this_process() -> Self {
        PROCESS_KEY.clone()
    }

    /// The key written as 64 hexadecimal characters, `None` for any other text.
    pub fn from_hex(text: &str) -> Option<Self> {
        bytes_from_hex(text)?.try_into().ok().map(Self)
    }

    /// The key in `secret.key` in the data folder, made when the file is missing.
    pub fn load_or_create(data_dir: &Path) -> Result<Self, InstanceKeyError> {
        let path = data_dir.join(INSTANCE_KEY_FILE);
        match std::fs::read_to_string(&path) {
            Ok(text) if text.is_empty() => Self::written_by_another_start(path),
            Ok(text) => Self::from_file_text(&text, path),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Self::create(data_dir, path),
            Err(error) => Err(read_error(error, path)),
        }
    }

    fn from_file_text(text: &str, path: PathBuf) -> Result<Self, InstanceKeyError> {
        Self::from_hex(text.trim()).ok_or(InstanceKeyError::Invalid { path })
    }

    fn create(data_dir: &Path, path: PathBuf) -> Result<Self, InstanceKeyError> {
        let create_error = |source| InstanceKeyError::Create {
            path: path.clone(),
            source,
        };
        std::fs::create_dir_all(data_dir).map_err(create_error)?;
        let mut file = match new_private_file(&path) {
            Ok(file) => file,
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
                return Self::written_by_another_start(path);
            }
            Err(error) => return Err(create_error(error)),
        };
        let written = Self::generate().map_err(io::Error::other).and_then(|key| {
            file.write_all(format!("{}\n", hex_from_bytes(&key.0)).as_bytes())?;
            file.sync_all()?;
            Ok(key)
        });
        written.map_err(|error| {
            // Half a key would stop every later start.
            let _ = std::fs::remove_file(&path);
            create_error(error)
        })
    }

    /// The key of a file that another start has made and may not have written yet.
    fn written_by_another_start(path: PathBuf) -> Result<Self, InstanceKeyError> {
        let mut text = String::new();
        for _ in 0..EMPTY_FILE_READS {
            text = match std::fs::read_to_string(&path) {
                Ok(text) => text,
                Err(error) => return Err(read_error(error, path)),
            };
            if !text.is_empty() {
                break;
            }
            std::thread::sleep(EMPTY_FILE_READ_PAUSE);
        }
        Self::from_file_text(&text, path)
    }

    /// The text encrypted with ChaCha20-Poly1305 under a new random nonce, as hexadecimal: the
    /// nonce, then the ciphertext with its tag. It decrypts only with the same `purpose`.
    pub fn encrypt(&self, text: &str, purpose: &str) -> Result<String, EncryptionError> {
        let mut nonce = [0; NONCE_LEN];
        getrandom::fill(&mut nonce).map_err(|_| EncryptionError::NoRandomBytes)?;
        let mut ciphertext = text.as_bytes().to_vec();
        self.cipher()
            .and_then(|cipher| {
                cipher.seal_in_place_append_tag(
                    Nonce::assume_unique_for_key(nonce),
                    Aad::from(purpose.as_bytes()),
                    &mut ciphertext,
                )
            })
            .map_err(|_| EncryptionError::Refused)?;
        Ok(hex_from_bytes(&nonce) + &hex_from_bytes(&ciphertext))
    }

    /// The text [`Self::encrypt`] was given, `None` with another key or purpose, or when the
    /// encrypted text was changed.
    pub fn decrypt(&self, encrypted: &str, purpose: &str) -> Option<String> {
        let mut bytes = bytes_from_hex(encrypted)?;
        let (nonce, ciphertext) = bytes.split_at_mut_checked(NONCE_LEN)?;
        let nonce = Nonce::try_assume_unique_for_key(nonce).ok()?;
        let text = self
            .cipher()
            .ok()?
            .open_in_place(nonce, Aad::from(purpose.as_bytes()), ciphertext)
            .ok()?;
        String::from_utf8(text.to_vec()).ok()
    }

    /// The signature of the text as hexadecimal, HMAC-SHA256 with a key made from the instance key for
    /// this `purpose` alone.
    pub fn sign(&self, text: &str, purpose: &str) -> String {
        hex_from_bytes(hmac::sign(&self.signing_key(purpose), text.as_bytes()).as_ref())
    }

    /// Whether [`Self::sign`] answers exactly this signature for the text and the purpose.
    pub fn has_signed(&self, text: &str, signature: &str, purpose: &str) -> bool {
        // Hexadecimal in capitals is the same bytes and still another text.
        bytes_from_hex(signature)
            .filter(|bytes| hex_from_bytes(bytes) == signature)
            .is_some_and(|bytes| {
                hmac::verify(&self.signing_key(purpose), text.as_bytes(), &bytes).is_ok()
            })
    }

    fn signing_key(&self, purpose: &str) -> hmac::Key {
        let instance_key = hmac::Key::new(hmac::HMAC_SHA256, &self.0);
        let purpose_key = hmac::sign(&instance_key, purpose.as_bytes());
        hmac::Key::new(hmac::HMAC_SHA256, purpose_key.as_ref())
    }

    fn cipher(&self) -> Result<LessSafeKey, ring::error::Unspecified> {
        UnboundKey::new(&CHACHA20_POLY1305, &self.0).map(LessSafeKey::new)
    }
}

/// The error of a failed read: text that is not UTF-8 is no key, anything else could not be read.
fn read_error(source: io::Error, path: PathBuf) -> InstanceKeyError {
    if source.kind() == io::ErrorKind::InvalidData {
        return InstanceKeyError::Invalid { path };
    }
    InstanceKeyError::Read { path, source }
}

/// A file that did not exist before, on Unix readable and writable only by the server's user.
fn new_private_file(path: &Path) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    options.open(path)
}

fn hex_from_bytes(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn bytes_from_hex(text: &str) -> Option<Vec<u8>> {
    let digits: Vec<u8> = text
        .chars()
        .map(|character| {
            character
                .to_digit(16)
                .and_then(|digit| digit.try_into().ok())
        })
        .collect::<Option<_>>()?;
    let (pairs, rest) = digits.as_chunks::<2>();
    if !rest.is_empty() {
        return None;
    }
    Some(pairs.iter().map(|[high, low]| high * 16 + low).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A data folder of the test's own that does not exist yet.
    fn missing_data_folder(test_name: &str) -> PathBuf {
        let folder = std::env::temp_dir().join(format!(
            "dbtablesketch-instance-key-{test_name}-{}",
            std::process::id()
        ));
        if folder.exists() {
            std::fs::remove_dir_all(&folder).expect("an earlier run's folder can be removed");
        }
        folder
    }

    // AC: SV-11.3
    #[test]
    fn sv_11_3_the_key_file_is_made_once_and_only_its_user_reads_it() {
        let data_dir = missing_data_folder("once");
        let first = InstanceKey::load_or_create(&data_dir).expect("the first start makes the key");
        let second = InstanceKey::load_or_create(&data_dir).expect("the second start reads it");
        assert!(first == second, "both starts have one key");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let metadata = std::fs::metadata(data_dir.join(INSTANCE_KEY_FILE))
                .expect("the key's file is there");
            assert_eq!(metadata.permissions().mode() & 0o777, 0o600);
        }
        std::fs::remove_dir_all(&data_dir).expect("the test's folder can be removed");
    }

    // AC: SV-11.3
    #[test]
    fn sv_11_3_starts_at_the_same_time_have_one_key() {
        let data_dir = missing_data_folder("same-time");
        let starts: Vec<_> = (0..8)
            .map(|_| {
                let data_dir = data_dir.clone();
                std::thread::spawn(move || InstanceKey::load_or_create(&data_dir))
            })
            .collect();
        let keys: Vec<InstanceKey> = starts
            .into_iter()
            .map(|start| {
                start
                    .join()
                    .expect("no start panics")
                    .expect("every start has a key")
            })
            .collect();
        assert!(keys.iter().all(|key| *key == keys[0]), "the keys are one");
        std::fs::remove_dir_all(&data_dir).expect("the test's folder can be removed");
    }

    // AC: SV-11.3
    #[test]
    fn sv_11_3_a_file_without_a_key_is_refused_without_showing_it_and_stays() {
        let data_dir = missing_data_folder("refused");
        std::fs::create_dir_all(&data_dir).expect("the test's folder is made");
        let path = data_dir.join(INSTANCE_KEY_FILE);
        let written_text = "abc123".repeat(10);
        std::fs::write(&path, &written_text).expect("the file is written");
        let error = InstanceKey::load_or_create(&data_dir).expect_err("60 characters are no key");
        assert!(matches!(error, InstanceKeyError::Invalid { .. }));
        let message = format!("{error} {error:?}");
        assert!(message.contains(INSTANCE_KEY_FILE), "the file is named");
        assert!(!message.contains("abc123"), "the message holds the text");
        assert!(
            std::fs::read_to_string(&path).expect("the file is there") == written_text,
            "the file was changed"
        );
        std::fs::remove_dir_all(&data_dir).expect("the test's folder can be removed");
    }

    // AC: SV-11.2
    #[test]
    fn sv_11_2_a_text_decrypts_only_with_its_key_and_purpose() {
        let key = InstanceKey::generate().expect("the system gives random bytes");
        let other_key = InstanceKey::generate().expect("the system gives random bytes");
        let encrypted = key
            .encrypt("a mail password", "email")
            .expect("it encrypts");
        let again = key
            .encrypt("a mail password", "email")
            .expect("it encrypts");
        assert_ne!(encrypted, again, "every encryption has a nonce of its own");
        let decrypted = key.decrypt(&encrypted, "email");
        assert!(
            decrypted.as_deref() == Some("a mail password"),
            "it reads back"
        );
        assert!(key.decrypt(&encrypted, "provider").is_none());
        assert!(other_key.decrypt(&encrypted, "email").is_none());
        assert!(key.decrypt("", "email").is_none());
        assert!(
            key.decrypt(&encrypted[..encrypted.len() - 2], "email")
                .is_none()
        );
        let first_digit = if encrypted.starts_with('0') { "1" } else { "0" };
        let changed = format!("{first_digit}{}", &encrypted[1..]);
        assert!(key.decrypt(&changed, "email").is_none());
    }

    #[test]
    fn a_key_is_64_hexadecimal_characters_and_hides_itself() {
        assert!(InstanceKey::from_hex(&"aB".repeat(32)) == InstanceKey::from_hex(&"Ab".repeat(32)));
        for text in [
            "",
            "ab",
            &"ab".repeat(33),
            &"zz".repeat(32),
            &"é".repeat(32),
        ] {
            assert!(InstanceKey::from_hex(text).is_none(), "{text}");
        }
        let key = InstanceKey::from_hex(&"ab".repeat(32)).expect("64 characters are a key");
        assert_eq!(format!("{key:?}"), "InstanceKey([hidden])");
    }
}
