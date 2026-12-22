use std::env;
use std::fmt::Write as _;
use std::fs;
use std::io;
use std::path::PathBuf;

use serde_json::Value;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR")?);
    let schema_dir = manifest_dir.join("../../schemas");
    println!("cargo:rerun-if-changed={}", schema_dir.display());

    let mut files: Vec<_> = fs::read_dir(&schema_dir)
        .map_err(|error| io::Error::other(format!("read {}: {error}", schema_dir.display())))?
        .map(|entry| {
            entry
                .map(|entry| entry.path())
                .map_err(|error| io::Error::other(format!("read schema entry: {error}")))
        })
        .collect::<Result<Vec<_>, _>>()?;
    files.retain(|path| path.extension().and_then(|ext| ext.to_str()) == Some("json"));
    files.sort();

    let out_dir = PathBuf::from(env::var("OUT_DIR")?);
    let prepared_dir = out_dir.join("prepared-schemas");
    fs::create_dir_all(&prepared_dir)?;

    let mut modules = String::new();
    let mut tests = String::new();
    for path in &files {
        let stem = path
            .file_stem()
            .and_then(|name| name.to_str())
            .ok_or_else(|| io::Error::other("schema file name"))?;
        let mod_name = stem.replace('-', "_");
        let type_name = pascal(stem);
        println!("cargo:rerun-if-changed={}", path.display());

        let schema_path = if needs_prepare(stem) {
            let prepared = prepared_dir.join(format!("{stem}.json"));
            let text = fs::read_to_string(path)
                .map_err(|error| io::Error::other(format!("read {stem}: {error}")))?;
            let mut value: Value = serde_json::from_str(&text)
                .map_err(|error| io::Error::other(format!("parse {stem}: {error}")))?;
            prepare_schema(&mut value, Some(&type_name), true);
            fs::write(&prepared, serde_json::to_string(&value)?)
                .map_err(|error| io::Error::other(format!("write {stem}: {error}")))?;
            prepared
        } else {
            path.clone()
        };

        writeln!(
            modules,
            "pub mod {mod_name} {{\n    typify::import_types!(schema = \"{}\");\n}}",
            schema_path.display()
        )?;
        writeln!(
            tests,
            "#[test]\nfn round_trip_{mod_name}() {{\n    round_trip::<crate::schemas::{mod_name}::{type_name}>(\"{stem}.json\");\n}}"
        )?;
    }

    fs::write(out_dir.join("schemas.rs"), modules)?;
    fs::write(out_dir.join("round_trip_tests.rs"), tests)?;
    Ok(())
}

fn needs_prepare(stem: &str) -> bool {
    matches!(
        stem,
        "bridge-dispatch" | "bridge-protocol-error" | "bridge-reply" | "bridge-session-result"
    )
}

fn prepare_schema(value: &mut Value, title: Option<&str>, is_root: bool) {
    let Some(object) = value.as_object_mut() else {
        return;
    };

    relax_colliding_string_enum(object);

    if !is_root && !object.contains_key("title") {
        if let Some(title) = title {
            object.insert("title".to_owned(), Value::String(title.to_owned()));
        }
    }

    let prefix = title.unwrap_or("").to_owned();
    if let Some(properties) = object.get_mut("properties").and_then(Value::as_object_mut) {
        let keys: Vec<String> = properties.keys().cloned().collect();
        for key in keys {
            let child_title = format!("{prefix}{}", pascal(&key));
            if let Some(child) = properties.get_mut(&key) {
                prepare_schema(child, Some(&child_title), false);
            }
        }
    }

    for keyword in ["oneOf", "anyOf", "allOf"] {
        let Some(branches) = object.get_mut(keyword).and_then(Value::as_array_mut) else {
            continue;
        };
        for (index, branch) in branches.iter_mut().enumerate() {
            let branch_title = branch_title(branch, &prefix, index);
            prepare_schema(branch, Some(&branch_title), false);
        }
    }

    if let Some(items) = object.get_mut("items") {
        let item_title = format!("{prefix}Item");
        prepare_schema(items, Some(&item_title), false);
    }
}

fn branch_title(branch: &Value, prefix: &str, index: usize) -> String {
    if let Some(name) = string_const(branch, "op").or_else(|| string_const(branch, "status")) {
        return format!("{prefix}{}", pascal(&name));
    }
    if let Some(description) = branch
        .pointer("/properties/result/description")
        .and_then(Value::as_str)
    {
        return format!("{prefix}{}", pascal(description));
    }
    format!("{prefix}Variant{index}")
}

fn string_const(branch: &Value, key: &str) -> Option<String> {
    branch
        .pointer(&format!("/properties/{key}/const"))
        .and_then(Value::as_str)
        .map(str::to_owned)
}

fn relax_colliding_string_enum(object: &mut serde_json::Map<String, Value>) {
    let Some(values) = object.get("enum").and_then(Value::as_array) else {
        return;
    };
    let names: Vec<String> = values
        .iter()
        .filter_map(Value::as_str)
        .map(pascal)
        .collect();
    if names.len() != values.len() {
        return;
    }
    let unique = names
        .iter()
        .collect::<std::collections::BTreeSet<_>>()
        .len()
        == names.len();
    if !unique {
        object.remove("enum");
    }
}

fn pascal(kebab: &str) -> String {
    kebab
        .split(|character: char| !character.is_ascii_alphanumeric())
        .filter(|part| !part.is_empty())
        .map(|part| {
            let mut chars = part.chars();
            chars.next().map_or_else(String::new, |first| {
                let mut titled = first.to_uppercase().collect::<String>();
                titled.push_str(chars.as_str());
                titled
            })
        })
        .collect()
}
