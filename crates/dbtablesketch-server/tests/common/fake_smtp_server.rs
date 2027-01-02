//! A mail server that runs inside a test (SV-11.8): plain, STARTTLS or TLS on a free local port. It
//! keeps the mails, the sign-ins and the commands it gets, and can refuse a step, never answer it,
//! offer no STARTTLS or show a wrong certificate. Its certificate is made for each server.

use std::collections::HashMap;
use std::net::Ipv4Addr;
use std::sync::{Arc, Mutex};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use dbtablesketch_server::features::email::settings::SmtpSecurity;
use dbtablesketch_server::infrastructure::smtp_sender::SmtpSender;
use lettre::transport::smtp::client::Certificate;
use rcgen::{BasicConstraints, CertificateParams, IsCa, Issuer, KeyPair, KeyUsagePurpose};
use rustls::ServerConfig;
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, AsyncRead, AsyncWrite, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};
use tokio_rustls::TlsAcceptor;

use super::email_server::mail_password;

/// The username the tests sign in to the mail server with.
pub const MAIL_USERNAME: &str = "diagrams";

/// A point of the conversation the fake server answers at.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum SmtpMoment {
    Greeting,
    Hello,
    Starttls,
    SignIn,
    Sender,
    Recipient,
    Data,
    /// The end of the mail's content.
    Content,
    Goodbye,
}

/// What the server does at a moment instead of its usual answer.
#[derive(Clone, Debug)]
enum OtherAnswer {
    /// One or more whole lines.
    Reply(String),
    Nothing,
}

/// A mail as it arrived.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ReceivedMail {
    pub sender: String,
    pub recipients: Vec<String>,
    /// The headers and the body.
    pub content: String,
    pub is_encrypted: bool,
}

impl ReceivedMail {
    /// The part of this media type as a person reads it, with its transfer encoding undone.
    pub fn part(&self, media_type: &str) -> String {
        let content_type = format!("Content-Type: {media_type}");
        let (headers, body) = self
            .content
            .split("\n--")
            .filter_map(|part| part.split_once("\n\n"))
            .find(|(headers, _)| headers.contains(&content_type))
            .expect("the mail has the part");
        let bytes = if headers.contains("Content-Transfer-Encoding: base64") {
            let encoded: String = body.split_whitespace().collect();
            STANDARD.decode(encoded).expect("the part is Base64")
        } else if headers.contains("Content-Transfer-Encoding: quoted-printable") {
            quoted_printable_bytes(body)
        } else {
            body.as_bytes().to_vec()
        };
        let text = String::from_utf8(bytes).expect("the part is UTF-8");
        text.replace("\r\n", "\n")
    }
}

/// Undoes quoted-printable: `=` ends a line that goes on, or stands before a byte's two digits.
fn quoted_printable_bytes(encoded: &str) -> Vec<u8> {
    let joined = encoded.replace("=\n", "");
    let mut pieces = joined.split('=');
    let mut bytes = pieces.next().unwrap_or_default().as_bytes().to_vec();
    for piece in pieces {
        let (digits, rest) = piece.split_at(2);
        bytes.push(u8::from_str_radix(digits, 16).expect("two hexadecimal digits"));
        bytes.extend_from_slice(rest.as_bytes());
    }
    bytes
}

/// Everything the server got. Not `Debug`: it holds the password.
#[derive(Clone, Default)]
pub struct Received {
    pub connection_count: usize,
    /// The first word of each command.
    pub commands: Vec<String>,
    /// The username and the password of each sign-in.
    pub sign_ins: Vec<(String, String)>,
    pub mails: Vec<ReceivedMail>,
}

/// How a server is started.
pub struct FakeSmtpServerPlan {
    security: SmtpSecurity,
    offers_starttls: bool,
    offers_sign_in: bool,
    certificate_host: &'static str,
    other_answers: HashMap<SmtpMoment, OtherAnswer>,
}

impl FakeSmtpServerPlan {
    /// A server that takes every mail over this kind of connection.
    pub fn new(security: SmtpSecurity) -> Self {
        Self {
            security,
            offers_starttls: security == SmtpSecurity::Starttls,
            offers_sign_in: true,
            certificate_host: "localhost",
            other_answers: HashMap::new(),
        }
    }

    pub fn without_starttls(self) -> Self {
        Self {
            offers_starttls: false,
            ..self
        }
    }

    pub fn without_sign_in(self) -> Self {
        Self {
            offers_sign_in: false,
            ..self
        }
    }

    /// With a certificate for another host than `localhost`.
    pub fn with_certificate_for(self, certificate_host: &'static str) -> Self {
        Self {
            certificate_host,
            ..self
        }
    }

    /// Answers the moment with this line.
    pub fn replying(mut self, moment: SmtpMoment, reply: &str) -> Self {
        let reply = OtherAnswer::Reply(format!("{reply}\r\n"));
        self.other_answers.insert(moment, reply);
        self
    }

    /// Keeps the connection open at the moment and never answers.
    pub fn silent_at(mut self, moment: SmtpMoment) -> Self {
        self.other_answers.insert(moment, OtherAnswer::Nothing);
        self
    }

    /// Starts the server. It runs until the test ends.
    pub async fn start(self) -> FakeSmtpServer {
        let (authority, tls_acceptor) = certificate_for(self.certificate_host);
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
            .await
            .expect("a free port");
        let port = listener.local_addr().expect("its address").port();
        let security = self.security;
        let received = Arc::new(Mutex::new(Received::default()));
        let conversation = Conversation {
            plan: Arc::new(self),
            tls_acceptor,
            received: Arc::clone(&received),
        };
        tokio::spawn(async move {
            while let Ok((connection, _)) = listener.accept().await {
                let conversation = conversation.clone();
                tokio::spawn(async move { conversation.serve(connection).await });
            }
        });
        FakeSmtpServer {
            port,
            security,
            authority,
            received,
        }
    }
}

/// A running fake server.
pub struct FakeSmtpServer {
    pub port: u16,
    security: SmtpSecurity,
    authority: CertificateDer<'static>,
    received: Arc<Mutex<Received>>,
}

impl FakeSmtpServer {
    /// What the server got so far.
    pub fn received(&self) -> Received {
        self.received
            .lock()
            .expect("the record is not poisoned")
            .clone()
    }

    /// A sender that trusts this server's authority and no other.
    pub fn trusting_sender(&self) -> SmtpSender {
        let authority = Certificate::from_der(self.authority.to_vec()).expect("a certificate");
        SmtpSender::default().trusting_only(authority)
    }

    /// The body of a `PUT` that sets this server up, with a sign-in unless it has no protection.
    pub fn email_settings(&self) -> Value {
        let mut settings = json!({
            "enabled": true,
            "host": "localhost",
            "port": self.port,
            "security": self.security.name(),
            "sender_address": "diagrams@example.com",
            "sender_name": "Diagrams",
        });
        if self.security != SmtpSecurity::Unprotected {
            settings["username"] = json!(MAIL_USERNAME);
            settings["password"] = json!(mail_password());
        }
        settings
    }
}

/// A new authority, and what a server with a certificate it signed for the host needs.
pub(super) fn certificate_for(host: &str) -> (CertificateDer<'static>, TlsAcceptor) {
    let authority_key = KeyPair::generate().expect("a key");
    let mut authority_parameters =
        CertificateParams::new(Vec::<String>::new()).expect("no names are valid names");
    authority_parameters.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    authority_parameters.key_usages = vec![KeyUsagePurpose::KeyCertSign];
    let authority = authority_parameters
        .self_signed(&authority_key)
        .expect("the authority signs itself");
    let issuer = Issuer::new(authority_parameters, authority_key);

    let server_key = KeyPair::generate().expect("a key");
    let certificate = CertificateParams::new(vec![host.to_owned()])
        .expect("a host name")
        .signed_by(&server_key, &issuer)
        .expect("the authority signs the certificate");
    let private_key = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(server_key.serialize_der()));
    // Deprecated for its missing post-quantum key exchange; the server uses the same provider.
    #[allow(deprecated)]
    let tls_provider = rustls::crypto::ring::default_provider();
    let server_config = ServerConfig::builder_with_provider(Arc::new(tls_provider))
        .with_safe_default_protocol_versions()
        .expect("the provider has the default versions")
        .with_no_client_auth()
        .with_single_cert(vec![certificate.der().clone()], private_key)
        .expect("the key belongs to the certificate");
    let acceptor = TlsAcceptor::from(Arc::new(server_config));
    (authority.der().clone(), acceptor)
}

/// What each connection is served with.
#[derive(Clone)]
struct Conversation {
    plan: Arc<FakeSmtpServerPlan>,
    tls_acceptor: TlsAcceptor,
    received: Arc<Mutex<Received>>,
}

impl Conversation {
    fn record(&self, change: impl FnOnce(&mut Received)) {
        change(&mut self.received.lock().expect("the record is not poisoned"));
    }

    /// Serves one connection. A connection or a handshake that breaks only ends it.
    async fn serve(&self, connection: TcpStream) {
        self.record(|received| received.connection_count += 1);
        if self.plan.security == SmtpSecurity::Tls {
            if let Ok(encrypted) = self.tls_acceptor.accept(connection).await {
                self.talk(encrypted, true, true).await;
            }
            return;
        }
        let Some(connection) = self.talk(connection, false, true).await else {
            return;
        };
        if let Ok(encrypted) = self.tls_acceptor.accept(connection).await {
            self.talk(encrypted, true, false).await;
        }
    }

    /// Answers the commands. Gives the connection back when it changes to TLS.
    async fn talk<Connection>(
        &self,
        connection: Connection,
        is_encrypted: bool,
        has_greeting: bool,
    ) -> Option<Connection>
    where
        Connection: AsyncRead + AsyncWrite + Unpin,
    {
        let mut connection = BufReader::new(connection);
        if has_greeting {
            self.answer(&mut connection, SmtpMoment::Greeting, "220 localhost\r\n")
                .await?;
        }
        let mut sender = String::new();
        let mut recipients = Vec::new();
        loop {
            let line = read_line(&mut connection).await?;
            let command = line
                .split([' ', ':'])
                .next()
                .unwrap_or_default()
                .to_uppercase();
            self.record(|received| received.commands.push(command.clone()));
            let (moment, usual_reply) = match command.as_str() {
                "EHLO" => (SmtpMoment::Hello, self.hello(is_encrypted)),
                "STARTTLS" => (SmtpMoment::Starttls, "220 Go ahead\r\n".to_owned()),
                "AUTH" => {
                    let sign_in = sign_in_of(&line);
                    self.record(|received| received.sign_ins.push(sign_in));
                    (SmtpMoment::SignIn, "235 Signed in\r\n".to_owned())
                }
                "MAIL" => {
                    sender = address_of(&line);
                    (SmtpMoment::Sender, "250 OK\r\n".to_owned())
                }
                "RCPT" => {
                    recipients.push(address_of(&line));
                    (SmtpMoment::Recipient, "250 OK\r\n".to_owned())
                }
                "DATA" => (SmtpMoment::Data, "354 Go ahead\r\n".to_owned()),
                "QUIT" => (SmtpMoment::Goodbye, "221 Goodbye\r\n".to_owned()),
                _ => (SmtpMoment::Hello, "500 Unknown command\r\n".to_owned()),
            };
            let is_usual = self.answer(&mut connection, moment, &usual_reply).await?;
            match moment {
                SmtpMoment::Starttls if is_usual => return Some(connection.into_inner()),
                SmtpMoment::Goodbye => return None,
                SmtpMoment::Data if is_usual => {
                    let mail = ReceivedMail {
                        sender: sender.clone(),
                        recipients: std::mem::take(&mut recipients),
                        content: read_content(&mut connection).await?,
                        is_encrypted,
                    };
                    self.record(|received| received.mails.push(mail));
                    self.answer(&mut connection, SmtpMoment::Content, "250 Taken\r\n")
                        .await?;
                }
                _ => {}
            }
        }
    }

    /// The answer to `EHLO`, with what the server offers.
    fn hello(&self, is_encrypted: bool) -> String {
        let mut reply = "250-localhost\r\n".to_owned();
        if self.plan.offers_starttls && !is_encrypted {
            reply.push_str("250-STARTTLS\r\n");
        }
        // Offered without TLS too, so that a client that would use it there is caught.
        if self.plan.offers_sign_in {
            reply.push_str("250-AUTH PLAIN\r\n");
        }
        reply.push_str("250 8BITMIME\r\n");
        reply
    }

    /// Sends the moment's answer and says whether it was the usual one; `None` when the connection
    /// is gone.
    async fn answer<Connection>(
        &self,
        connection: &mut BufReader<Connection>,
        moment: SmtpMoment,
        usual_reply: &str,
    ) -> Option<bool>
    where
        Connection: AsyncRead + AsyncWrite + Unpin,
    {
        let (reply, is_usual) = match self.plan.other_answers.get(&moment) {
            None => (usual_reply, true),
            Some(OtherAnswer::Reply(reply)) => (reply.as_str(), false),
            Some(OtherAnswer::Nothing) => std::future::pending().await,
        };
        connection.write_all(reply.as_bytes()).await.ok()?;
        connection.flush().await.ok()?;
        Some(is_usual)
    }
}

/// The next line without its end, `None` when the connection is gone.
async fn read_line<Connection>(connection: &mut BufReader<Connection>) -> Option<String>
where
    Connection: AsyncRead + Unpin,
{
    let mut line = String::new();
    let byte_count = connection.read_line(&mut line).await.ok()?;
    (byte_count > 0).then(|| line.trim_end_matches(['\r', '\n']).to_owned())
}

/// A mail's lines up to the single dot.
async fn read_content<Connection>(connection: &mut BufReader<Connection>) -> Option<String>
where
    Connection: AsyncRead + Unpin,
{
    let mut content = String::new();
    loop {
        let line = read_line(connection).await?;
        if line == "." {
            return Some(content);
        }
        content.push_str(line.strip_prefix('.').unwrap_or(&line));
        content.push('\n');
    }
}

/// The address between the angle brackets of `MAIL FROM` or `RCPT TO`.
fn address_of(line: &str) -> String {
    line.split_once('<')
        .and_then(|(_, rest)| rest.split_once('>'))
        .map(|(address, _)| address.to_owned())
        .unwrap_or_default()
}

/// The username and the password of an `AUTH PLAIN` line.
fn sign_in_of(line: &str) -> (String, String) {
    let encoded = line.rsplit(' ').next().unwrap_or_default();
    let decoded = STANDARD.decode(encoded).unwrap_or_default();
    let text = String::from_utf8_lossy(&decoded).into_owned();
    let mut parts = text.split('\0').skip(1).map(str::to_owned);
    (
        parts.next().unwrap_or_default(),
        parts.next().unwrap_or_default(),
    )
}
