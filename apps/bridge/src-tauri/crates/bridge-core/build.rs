use std::fs;
use std::path::PathBuf;

use serde_json::Value;

fn main() {
    let manifest_dir =
        PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let schema_dir = manifest_dir.join("../../schemas");
    println!("cargo:rerun-if-changed={}", schema_dir.display());

    let mut files: Vec<_> = fs::read_dir(&schema_dir)
        .unwrap_or_else(|error| panic!("read {}: {error}", schema_dir.display()))
        .map(|entry| entry.unwrap_or_else(|error| panic!("read schema entry: {error}")))
        .map(|entry| entry.path())
        .filter(|path| path.extension().and_then(|ext| ext.to_str()) == Some("json"))
        .collect();
    files.sort();

    let out_dir = PathBuf::from(std::env::var("OUT_DIR").expect("OUT_DIR"));
    let prepared_dir = out_dir.join("prepared-schemas");
    fs::create_dir_all(&prepared_dir).expect("create prepared schema dir");

    let mut modules = String::new();
    let mut tests = String::new();
    for path in &files {
        let stem = path
            .file_stem()
            .and_then(|name| name.to_str())
            .unwrap_or_else(|| panic!("schema file name"));
        let mod_name = stem.replace('-', "_");
        let type_name = pascal(stem);
        println!("cargo:rerun-if-changed={}", path.display());

        let schema_path = if needs_prepare(stem) {
            let prepared = prepared_dir.join(format!("{stem}.json"));
            let text =
                fs::read_to_string(path).unwrap_or_else(|error| panic!("read {stem}: {error}"));
            let mut value: Value =
                serde_json::from_str(&text).unwrap_or_else(|error| panic!("parse {stem}: {error}"));
            prepare_schema(&mut value, Some(&type_name), true);
            fs::write(
                &prepared,
                serde_json::to_string(&value).expect("write schema"),
            )
            .unwrap_or_else(|error| panic!("write {stem}: {error}"));
            prepared
        } else {
            path.clone()
        };

        modules.push_str(&format!(
            "pub mod {mod_name} {{\n    typify::import_types!(schema = \"{}\");\n}}\n",
            schema_path.display()
        ));
        tests.push_str(&format!(
            "#[test]\nfn round_trip_{mod_name}() {{\n    round_trip::<crate::schemas::{mod_name}::{type_name}>(\"{stem}.json\");\n}}\n"
        ));
    }

    fs::write(out_dir.join("schemas.rs"), modules).expect("write schemas.rs");
    fs::write(out_dir.join("round_trip_tests.rs"), tests).expect("write round_trip_tests.rs");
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
            match chars.next() {
                None => String::new(),
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
            }
        })
        .collect()
}
