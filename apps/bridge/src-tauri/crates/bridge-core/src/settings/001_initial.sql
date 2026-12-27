CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE connector_state (
    api_origin TEXT NOT NULL,
    user_id TEXT NOT NULL,
    connector TEXT NOT NULL,
    account_ref TEXT NOT NULL,
    account_label TEXT,
    watermark_ms INTEGER,
    recent_urns TEXT NOT NULL DEFAULT '[]',
    session TEXT NOT NULL,
    last_success_at INTEGER,
    throttle_day TEXT,
    throttle_streak INTEGER NOT NULL DEFAULT 0,
    watching INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (api_origin, user_id, connector, account_ref)
);

CREATE TABLE sync_run (
    id TEXT PRIMARY KEY,
    api_origin TEXT NOT NULL,
    user_id TEXT NOT NULL,
    connector TEXT NOT NULL,
    account_ref TEXT NOT NULL,
    trigger TEXT NOT NULL,
    status TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    cursor_json TEXT,
    discovered INTEGER NOT NULL DEFAULT 0,
    imported INTEGER NOT NULL DEFAULT 0,
    enriched INTEGER NOT NULL DEFAULT 0,
    failed INTEGER NOT NULL DEFAULT 0,
    error_code TEXT
);

CREATE TABLE device (
    api_origin TEXT NOT NULL,
    user_id TEXT NOT NULL,
    install_id TEXT NOT NULL,
    server_id TEXT,
    name TEXT NOT NULL,
    platform TEXT NOT NULL,
    app_version TEXT NOT NULL,
    PRIMARY KEY (api_origin, user_id)
);
