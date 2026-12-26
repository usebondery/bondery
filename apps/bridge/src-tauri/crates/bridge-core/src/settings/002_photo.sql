CREATE TABLE photo (
    api_origin TEXT NOT NULL,
    user_id TEXT NOT NULL,
    owner TEXT NOT NULL,
    account_ref TEXT NOT NULL,
    source TEXT NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (api_origin, user_id, owner)
);
