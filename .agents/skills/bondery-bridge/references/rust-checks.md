# Rust checks and clippy

Toolchain: `export PATH="$HOME/.cargo/bin:$PATH"`. Pin: `apps/bridge/src-tauri/rust-toolchain.toml` (`1.100.1`, clippy, rustfmt).

## Commands

From `apps/bridge/src-tauri`:

```bash
cargo fmt --check
cargo test -p bridge-core
cargo clippy --workspace --all-targets --all-features -- -D warnings
```

When `pkg-config --exists webkit2gtk-4.1` fails, run clippy on the core crate only:

```bash
cargo clippy -p bridge-core --all-targets --all-features -- -D warnings
```

Run clippy on Windows too before a change to `#[cfg(windows)]` code, because Linux and macOS do not compile it.

`pnpm run check:changed` runs the Rust step when `apps/bridge/src-tauri/**` changes.

## Clippy

Workspace lints live in `apps/bridge/src-tauri/Cargo.toml`: `all`, `pedantic`, `nursery`, `cargo`, plus selected restriction lints. `-D warnings` turns every warn into an error.

Silence a lint only with:

```rust
#[expect(clippy::needless_pass_by_value, reason = "Tauri command extractors pass AppHandle by value")]
```

Put the attribute on the smallest item. The `reason` is required (`allow_attributes_without_reason`).

Do not use `#[allow(...)]`.

## Thresholds

`apps/bridge/src-tauri/clippy.toml`:

| Key                              | Value |
| -------------------------------- | ----- |
| `cognitive-complexity-threshold` | 15    |
| `too-many-lines-threshold`       | 70    |

Tests may unwrap, expect, panic, and print. Those allows are in `clippy.toml`, not in source.

## Checklist

- [ ] `cargo fmt --check` passed
- [ ] `cargo test -p bridge-core` passed
- [ ] Clippy passed with `-D warnings`
- [ ] Every silence is `#[expect(..., reason = "...")]`
