# Schema pipeline

Contracts are defined once.

```text
Zod (@bondery/schemas/bridge)
  → JSON Schema (scripts/pkg/export-bridge-json-schema.mjs)
  → apps/bridge/src-tauri/schemas/*.json
  → typify in bridge-core/build.rs
```

## Steps

1. Edit Zod in `packages/schemas/src/bridge/`. Describe every field.
2. Build `@bondery/schemas` so `dist/bridge` exists.
3. Run the export script, or `pnpm run check:bridge-schemas`. The check fails on drift.
4. `bridge-core` `build.rs` emits one module per JSON file and calls `typify::import_types!`.

Generated JSON stays outside `packages/*` (`bondery-core`). Do not hand-edit `apps/bridge/src-tauri/schemas/*.json`. Do not hand-write the matching Rust structs.

The connector status enum is the UX state table. Tray, Settings, heartbeat, API, and webapp badges read that one enum.

## Checklist

- [ ] Zod is the only handwritten contract
- [ ] `pnpm run check:bridge-schemas` passed
- [ ] `cargo test -p bridge-core` still compiles generated types
