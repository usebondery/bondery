//! Tray menu and notification decisions. No windowing toolkit.

mod badge;
mod menu;
mod notifications;
mod time;

pub use badge::{hover_text, TrayBadge};
pub use menu::{
    build_menu, menu_labels, status_line, tooltip, MenuAction, MenuContext, MenuItem, MenuPlatform,
};
pub use notifications::{
    commit_notice, plan_notice, reconcile, NoticeInput, NoticeKind, NoticeLedger, NoticeTarget,
    PlannedNotice,
};
pub use time::{format_clock, format_when, local_day, weekday_label};
