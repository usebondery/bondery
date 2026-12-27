use bridge_core::MenuItem;
use tauri::menu::{Menu, MenuItem as TauriItem, PredefinedMenuItem};
use tauri::AppHandle;

pub fn render(app: &AppHandle, items: &[MenuItem]) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::new(app)?;
    for (index, item) in items.iter().enumerate() {
        match item {
            // A native menu has one disabled row for the header.
            MenuItem::Header { title, line } => {
                let label = line.as_ref().unwrap_or(title);
                let entry = TauriItem::with_id(app, "header", label, false, None::<&str>)?;
                menu.append(&entry)?;
            }
            MenuItem::Separator => {
                menu.append(&PredefinedMenuItem::separator(app)?)?;
            }
            MenuItem::Entry {
                action,
                label,
                enabled,
                accelerator,
                ..
            } => {
                let id =
                    action.map_or_else(|| format!("label-{index}"), |value| value.id().to_owned());
                let entry = TauriItem::with_id(app, id, label, *enabled, *accelerator)?;
                menu.append(&entry)?;
            }
        }
    }
    Ok(menu)
}
