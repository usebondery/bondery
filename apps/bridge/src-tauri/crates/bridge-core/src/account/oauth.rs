use base64::Engine;
use sha2::{Digest, Sha256};

const VERIFIER_BYTES: usize = 32;
const STATE_BYTES: usize = 32;

pub struct Pkce {
    pub verifier: String,
    pub challenge: String,
}

pub fn generate_pkce() -> Result<Pkce, getrandom::Error> {
    let verifier = random_token(VERIFIER_BYTES)?;
    let challenge = challenge_s256(&verifier);
    Ok(Pkce {
        verifier,
        challenge,
    })
}

pub fn challenge_s256(verifier: &str) -> String {
    let digest = Sha256::digest(verifier.as_bytes());
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(digest)
}

pub fn generate_state() -> Result<String, getrandom::Error> {
    random_token(STATE_BYTES)
}

pub fn states_match(expected: &str, returned: &str) -> bool {
    let left = expected.as_bytes();
    let right = returned.as_bytes();
    let mut diff = left.len() ^ right.len();
    let len = left.len().max(right.len());
    for index in 0..len {
        let left_byte = left.get(index).copied().unwrap_or(0);
        let right_byte = right.get(index).copied().unwrap_or(0);
        diff |= usize::from(left_byte ^ right_byte);
    }
    diff == 0
}

pub fn authorize_url(
    endpoint: &str,
    client_id: &str,
    redirect_uri: &str,
    challenge: &str,
    state: &str,
    scope: &str,
    resource: &str,
) -> Result<String, url::ParseError> {
    let mut url = url::Url::parse(endpoint)?;
    url.query_pairs_mut()
        .append_pair("response_type", "code")
        .append_pair("client_id", client_id)
        .append_pair("redirect_uri", redirect_uri)
        .append_pair("code_challenge", challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", state)
        .append_pair("scope", scope)
        .append_pair("resource", resource);
    Ok(url.to_string())
}

fn random_token(bytes: usize) -> Result<String, getrandom::Error> {
    let mut buffer = vec![0_u8; bytes];
    getrandom::getrandom(&mut buffer)?;
    Ok(base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(buffer))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_matches_the_rfc_vector_and_uses_the_unreserved_set() {
        let verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
        assert_eq!(
            challenge_s256(verifier),
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        );
        let pkce = generate_pkce().expect("pkce");
        assert!(pkce.verifier.len() >= 43 && pkce.verifier.len() <= 128);
        assert!(pkce.verifier.chars().all(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '-' | '.' | '_' | '~')
        }));
        assert_eq!(pkce.challenge, challenge_s256(&pkce.verifier));
        assert_ne!(pkce.challenge, pkce.verifier);
    }

    #[test]
    fn state_check_rejects_a_mismatch() {
        let state = generate_state().expect("state");
        assert!(states_match(&state, &state));
        assert!(!states_match(&state, "other-state-value-that-is-different"));
        let mut bytes = state.clone().into_bytes();
        bytes[0] ^= 0x01;
        let flipped = String::from_utf8(bytes).expect("flipped state stays utf-8");
        assert!(!states_match(&state, &flipped));
        assert!(!states_match(&state, ""));
    }

    #[test]
    fn authorize_url_carries_pkce_state_and_resource() {
        let url = authorize_url(
            "https://api.example.test/auth/oauth2/authorize",
            "bondery-bridge",
            "http://127.0.0.1:4312/oauth/callback",
            "challenge",
            "state-value",
            "openid profile email offline_access api:access",
            "https://api.example.test",
        )
        .expect("url");
        let parsed = url::Url::parse(&url).expect("parse");
        let pairs: Vec<(String, String)> = parsed
            .query_pairs()
            .map(|(key, value)| (key.into_owned(), value.into_owned()))
            .collect();
        assert!(pairs.contains(&("response_type".into(), "code".into())));
        assert!(pairs.contains(&("client_id".into(), "bondery-bridge".into())));
        assert!(pairs.contains(&("code_challenge_method".into(), "S256".into())));
        assert!(pairs.contains(&("state".into(), "state-value".into())));
        assert!(pairs.contains(&("resource".into(), "https://api.example.test".into())));
        assert!(pairs.iter().any(|(key, value)| {
            key == "redirect_uri" && value == "http://127.0.0.1:4312/oauth/callback"
        }));
    }
}
