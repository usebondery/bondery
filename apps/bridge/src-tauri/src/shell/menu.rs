use bridge_core::{MenuAction, MenuItem};
use tauri::menu::{Menu, MenuItem as TauriItem, PredefinedMenuItem};
use tauri::AppHandle;

pub fn render(app: &AppHandle, items: &[MenuItem]) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::new(app)?;
    for (index, item) in items.iter().enumerate() {
        match item {
            MenuItem::Separator => {
                menu.append(&PredefinedMenuItem::separator(app)?)?;
            }
            MenuItem::Entry {
                action,
                label,
                enabled,
                accelerator,
            } => {
                let id = action
                    .map(MenuAction::id)
                    .map(str::to_owned)
                    .unwrap_or_else(|| format!("label-{index}"));
                let entry = TauriItem::with_id(app, id, label, *enabled, *accelerator)?;
                menu.append(&entry)?;
            }
        }
    }
    Ok(menu)
}
