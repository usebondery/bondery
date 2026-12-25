use uuid::Uuid;

use crate::api::client::ApiClient;
use crate::error::Error;
use crate::platform::DesktopPlatform;
use crate::schemas::bridge_register_device_request::BridgeRegisterDeviceRequest;
use crate::schemas::bridge_register_device_response::BridgeRegisterDeviceResponse;

pub struct RegisteredDevice {
    pub server_id: String,
    pub install_id: String,
    pub name: String,
}

pub async fn register_device(
    http: &ApiClient,
    api_base_url: &str,
    install_id: Uuid,
    name: &str,
    platform: DesktopPlatform,
    app_version: &str,
    access_token: &str,
) -> Result<RegisteredDevice, Error> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > 80 {
        return Err(Error::Message(
            "The computer name must be between 1 and 80 characters.".to_owned(),
        ));
    }
    let payload = serde_json::json!({
        "appVersion": app_version,
        "installId": install_id.to_string(),
        "name": name,
        "platform": platform.as_wire(),
    });
    let request: BridgeRegisterDeviceRequest =
        serde_json::from_value(payload).map_err(|_error| {
            Error::Message("The device registration did not match the Bridge contract.".to_owned())
        })?;
    let url = join_origin(api_base_url, "bridge/devices")?;
    let response = http.post_json_bearer(&url, &request, access_token).await?;
    if response.status != 200 && response.status != 201 {
        return Err(response.rejection(&url));
    }
    let parsed: BridgeRegisterDeviceResponse =
        serde_json::from_str(&response.body).map_err(|_error| response.rejection(&url))?;
    let value = serde_json::to_value(&parsed)?;
    let device = value.get("device").cloned().ok_or(Error::ExchangeFailed)?;
    let server_id = device
        .get("id")
        .and_then(|item| item.as_str())
        .ok_or(Error::ExchangeFailed)?
        .to_owned();
    let returned_install = device
        .get("installId")
        .and_then(|item| item.as_str())
        .ok_or(Error::ExchangeFailed)?
        .to_owned();
    let returned_name = device
        .get("name")
        .and_then(|item| item.as_str())
        .unwrap_or(name)
        .to_owned();
    Ok(RegisteredDevice {
        server_id,
        install_id: returned_install,
        name: returned_name,
    })
}

pub fn join_origin(api_base_url: &str, path: &str) -> Result<String, Error> {
    let mut base = url::Url::parse(api_base_url).map_err(|_error| Error::BadManifest {
        host: crate::error::host_of(api_base_url),
    })?;
    if !base.path().ends_with('/') {
        base.set_path(&format!("{}/", base.path().trim_end_matches('/')));
    }
    base.join(path)
        .map(|url| url.to_string())
        .map_err(|_error| Error::BadManifest {
            host: crate::error::host_of(api_base_url),
        })
}
