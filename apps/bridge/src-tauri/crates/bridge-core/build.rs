use std::env;
use std::fmt::Write as _;
use std::fs;
use std::io;
use std::path::PathBuf;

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
        writeln!(
            modules,
            // `{:?}` writes an escaped string literal, so Windows backslashes stay intact.
            "pub mod {mod_name} {{\n    typify::import_types!(schema = {:?});\n}}",
            path.display().to_string()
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
