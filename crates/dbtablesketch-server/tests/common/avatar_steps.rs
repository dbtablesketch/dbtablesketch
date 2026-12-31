//! Photos and the requests that set, remove and read them (AC-07), for the tests of the server.

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::avatars::service::AVATAR_SIDE_PIXELS;

use super::sharing_server::{Answer, SharingServer};

pub const ACCOUNT_AVATAR_PATH: &str = "/api/account/avatar";

pub fn avatar_path(avatar_id: &str) -> String {
    format!("/api/avatars/{avatar_id}")
}

/// A JPEG whose header says this size, `length` bytes long in all and filled with `fill`, so two photos
/// tell apart. It shows nothing, which the server never finds out.
pub fn jpeg_of(width: u16, height: u16, length: usize, fill: u8) -> Vec<u8> {
    let mut image = vec![0xff, 0xd8, 0xff, 0xc0, 0, 11, 8];
    image.extend(height.to_be_bytes());
    image.extend(width.to_be_bytes());
    image.extend([1, 1, 0x11, 0]);
    image.extend([0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0]);
    image.resize(length - 2, fill);
    image.extend([0xff, 0xd9]);
    image
}

/// A photo as the browser sends it.
pub fn small_photo(fill: u8) -> Vec<u8> {
    jpeg_of(AVATAR_SIDE_PIXELS, AVATAR_SIDE_PIXELS, 2_000, fill)
}

/// The request to set a photo, signed in when a session token is given.
pub fn upload_request(
    content_type: Option<&str>,
    image: Vec<u8>,
    session_token: Option<&str>,
) -> Request<Body> {
    let mut request = Request::put(ACCOUNT_AVATAR_PATH);
    if let Some(session_token) = session_token {
        request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
    }
    if let Some(content_type) = content_type {
        request = request.header(CONTENT_TYPE, content_type);
    }
    request
        .body(Body::from(image))
        .expect("the request is valid")
}

/// Sets the photo of this session's person, checked to answer 200, and answers its id.
pub async fn set_photo(server: &SharingServer, image: Vec<u8>, session_token: &str) -> String {
    let request = upload_request(Some("image/jpeg"), image, Some(session_token));
    let answer = server.send_request(request).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()["avatar_id"]
        .as_str()
        .expect("a stored photo has an id")
        .to_owned()
}

pub async fn read_photo(
    server: &SharingServer,
    avatar_id: &str,
    session_token: Option<&str>,
) -> Answer {
    server
        .send(Method::GET, &avatar_path(avatar_id), None, session_token)
        .await
}
