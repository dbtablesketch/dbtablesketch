//! The providers a person can choose for their own key (AI-13.1, AI-13.5): the two public ones, whose
//! addresses are fixed here, and the addresses of the admin.

use std::collections::HashSet;

use crate::features::assistant::settings::{ProviderKind, ProviderServer, provider_address_of};

/// The most addresses an admin can add.
const MOST_ADDRESSES: usize = 50;

const NAME_MAX_CHARACTERS: usize = 100;

/// What the id of an address of the environment begins with. Its name follows, so a person's key stays
/// with it over a restart. An id of the page is a UUID, so the two never meet.
const ENVIRONMENT_ID_PREFIX: &str = "environment:";

/// The public providers: id, name, kind and address.
const PUBLIC_PROVIDERS: [(&str, &str, ProviderKind, &str); 2] = [
    (
        "openai",
        "OpenAI",
        ProviderKind::OpenaiCompatible,
        "https://api.openai.com/v1",
    ),
    (
        "anthropic",
        "Anthropic",
        ProviderKind::Anthropic,
        "https://api.anthropic.com/v1",
    ),
];

/// A provider of the list.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ListedProvider {
    /// What a person's key names it by.
    pub id: String,
    /// What people see.
    pub name: String,
    /// The API it speaks and its address, which a person is never told whole.
    pub server: ProviderServer,
}

impl ListedProvider {
    /// Whether what is sent there is encrypted on its way.
    pub fn is_encrypted(&self) -> bool {
        self.server.address.starts_with("https://")
    }
}

/// Everything a person can choose: the public providers, then the admin's addresses.
pub fn providers_to_choose(addresses: &[ListedProvider]) -> Vec<ListedProvider> {
    PUBLIC_PROVIDERS
        .into_iter()
        .map(|(id, name, kind, address)| ListedProvider {
            id: id.to_owned(),
            name: name.to_owned(),
            server: ProviderServer {
                kind,
                address: address.to_owned(),
            },
        })
        .chain(addresses.iter().cloned())
        .collect()
}

/// Whether the text can be the name of an address: one line that is not empty.
pub fn is_address_name(text: &str) -> bool {
    !text.trim().is_empty()
        && text.chars().count() <= NAME_MAX_CHARACTERS
        && !text.chars().any(char::is_control)
}

/// Whether the names can stand in one list: not too many, and none twice.
pub fn can_be_listed<'a>(names: impl IntoIterator<Item = &'a str>) -> bool {
    let mut seen_names = HashSet::new();
    names.into_iter().all(|name| seen_names.insert(name)) && seen_names.len() <= MOST_ADDRESSES
}

/// The addresses of the environment, written as `Name | kind | address` with a `;` between two. `None`
/// when any part of it is wrong.
pub fn addresses_of_environment(text: &str) -> Option<Vec<ListedProvider>> {
    let addresses = text
        .split(';')
        .map(str::trim)
        .filter(|entry| !entry.is_empty())
        .map(address_of_entry)
        .collect::<Option<Vec<_>>>()?;
    can_be_listed(addresses.iter().map(|address| address.name.as_str())).then_some(addresses)
}

fn address_of_entry(entry: &str) -> Option<ListedProvider> {
    let mut parts = entry.splitn(3, '|').map(str::trim);
    let (name, kind, address) = (parts.next()?, parts.next()?, parts.next()?);
    if !is_address_name(name) {
        return None;
    }
    Some(ListedProvider {
        id: format!("{ENVIRONMENT_ID_PREFIX}{name}"),
        name: name.to_owned(),
        server: ProviderServer {
            kind: ProviderKind::from_name(kind)?,
            address: provider_address_of(address)?,
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: AI-13.1
    #[test]
    fn ai_13_1_the_public_addresses_are_written_as_every_address_is() {
        for provider in providers_to_choose(&[]) {
            let address = provider.server.address.as_str();
            assert_eq!(provider_address_of(address).as_deref(), Some(address));
            assert!(provider.is_encrypted());
        }
    }

    // AC: AI-13.5
    #[test]
    fn ai_13_5_the_environment_names_addresses_with_their_kinds() {
        let addresses = addresses_of_environment(
            "Company models | openai_compatible | https://models.example.com/v1/ ;\n\
             Local | anthropic | http://localhost:8080/v1;",
        )
        .expect("the list is right");
        let told: Vec<_> = addresses
            .iter()
            .map(|address| {
                (
                    address.id.as_str(),
                    address.name.as_str(),
                    address.server.kind,
                    address.server.address.as_str(),
                    address.is_encrypted(),
                )
            })
            .collect();
        assert_eq!(
            told,
            [
                (
                    "environment:Company models",
                    "Company models",
                    ProviderKind::OpenaiCompatible,
                    "https://models.example.com/v1",
                    true,
                ),
                (
                    "environment:Local",
                    "Local",
                    ProviderKind::Anthropic,
                    "http://localhost:8080/v1",
                    false,
                ),
            ]
        );
    }

    // AC: AI-13.5
    #[test]
    fn ai_13_5_a_wrong_entry_of_the_environment_refuses_the_whole_list() {
        for text in [
            "https://models.example.com/v1",
            "Company models | https://models.example.com/v1",
            "Company models | other | https://models.example.com/v1",
            " | anthropic | https://models.example.com/v1",
            "Company models | anthropic | models.example.com",
            "One | anthropic | https://a.example.com; One | anthropic | https://b.example.com",
        ] {
            assert_eq!(addresses_of_environment(text), None, "{text}");
        }
        let too_many: String = (0..=MOST_ADDRESSES)
            .map(|number| format!("Models {number} | anthropic | https://a.example.com;"))
            .collect();
        assert_eq!(addresses_of_environment(&too_many), None);
    }
}
