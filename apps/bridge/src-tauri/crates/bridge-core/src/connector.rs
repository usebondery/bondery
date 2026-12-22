//! One connector, one webview data store.

use std::path::{Path, PathBuf};
use std::time::Duration;

/// Budgets from the connector policy. They are constants, not settings.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ConnectorPolicy {
    pub max_webviews: usize,
    pub max_discovery_pages: u32,
    pub max_imports_per_run: u32,
    pub max_enrichments_per_run: u32,
    pub max_enrichments_per_day: u32,
    pub request_gap_min: Duration,
    pub request_gap_max: Duration,
    pub item_gap_min: Duration,
    pub item_gap_max: Duration,
    pub min_hours_between_runs: u32,
}

pub trait Connector {
    fn id(&self) -> &'static str;
    fn display_name(&self) -> &'static str;
    fn policy(&self) -> ConnectorPolicy;
    fn session_url(&self) -> &'static str;
    fn data_dir(&self, app_data: &Path) -> PathBuf;
    fn profile_id(&self) -> [u8; 16];
}

/// Stable profile id for the `LinkedIn` webview. Cookies stay in this profile across launches.
pub const LINKEDIN_PROFILE_ID: [u8; 16] = [
    0x6b, 0x1d, 0x4e, 0x2a, 0x8c, 0x0b, 0x4d, 0x7e, 0x9f, 0x31, 0xa6, 0x55, 0x0c, 0x18, 0xd2, 0x47,
];

pub struct LinkedInConnector;

impl Connector for LinkedInConnector {
    fn id(&self) -> &'static str {
        "linkedin"
    }

    fn display_name(&self) -> &'static str {
        "LinkedIn"
    }

    fn policy(&self) -> ConnectorPolicy {
        ConnectorPolicy {
            max_webviews: 1,
            max_discovery_pages: 3,
            max_imports_per_run: 200,
            max_enrichments_per_run: 25,
            max_enrichments_per_day: 70,
            request_gap_min: Duration::from_millis(900),
            request_gap_max: Duration::from_millis(1800),
            item_gap_min: Duration::from_secs(20),
            item_gap_max: Duration::from_secs(45),
            min_hours_between_runs: 20,
        }
    }

    fn session_url(&self) -> &'static str {
        "https://www.linkedin.com/login"
    }

    fn data_dir(&self, app_data: &Path) -> PathBuf {
        app_data.join("webview").join(self.id())
    }

    fn profile_id(&self) -> [u8; 16] {
        LINKEDIN_PROFILE_ID
    }
}

#[must_use]
pub fn linkedin_data_dir(app_data: &Path) -> PathBuf {
    LinkedInConnector.data_dir(app_data)
}

#[must_use]
pub fn policy_holds(policy: &ConnectorPolicy) -> bool {
    policy.max_webviews >= 1
        && policy.max_discovery_pages >= 1
        && policy.max_imports_per_run > 0
        && policy.max_enrichments_per_run > 0
        && policy.max_enrichments_per_day >= policy.max_enrichments_per_run
        && policy.request_gap_max >= policy.request_gap_min
        && policy.item_gap_max >= policy.item_gap_min
        && policy.min_hours_between_runs > 0
}

/// Remove a connector data directory when it exists.
///
/// # Errors
///
/// Returns [`std::io::Error`] when the directory cannot be removed.
pub fn clear_connector_dir(path: &Path) -> std::io::Result<()> {
    if path.exists() {
        std::fs::remove_dir_all(path)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn linkedin_has_its_own_directory_and_a_stable_profile() {
        let policy = LinkedInConnector.policy();
        assert!(policy_holds(&policy));
        assert_eq!(policy.max_webviews, 1);
        let dir = linkedin_data_dir(Path::new("/data"));
        assert_eq!(dir, PathBuf::from("/data/webview/linkedin"));
        assert_eq!(LinkedInConnector.profile_id(), LINKEDIN_PROFILE_ID);
        assert_eq!(LINKEDIN_PROFILE_ID.len(), 16);
    }

    #[test]
    fn clear_connector_dir_removes_the_store() {
        let dir = std::env::temp_dir().join(format!("bridge-li-dir-{}", uuid::Uuid::now_v7()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("cookies"), b"secret").unwrap();
        clear_connector_dir(&dir).unwrap();
        assert!(!dir.exists());
    }
}
