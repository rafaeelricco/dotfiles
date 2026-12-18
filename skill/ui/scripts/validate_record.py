"""Validate one UI catalog record by name. Print success or list errors on stderr and exit 1."""

import argparse
import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker


ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def findings(name):
    schemas = {kind: read(ROOT / "schemas" / f"{kind}.schema.json")
               for kind in ("catalog", "site", "design", "section", "motion")}
    if not Draft202012Validator(schemas["site"]["properties"]["name"]).is_valid(name):
        return ["Invalid record name. Use lowercase letters and digits separated by single hyphens."]

    validators = {kind: Draft202012Validator(schema, format_checker=FormatChecker())
                  for kind, schema in schemas.items()}
    errors = []

    def check(path, kind):
        try:
            value = read(path)
        except (OSError, ValueError) as exc:
            errors.append(f"{path}: {exc}")
            return None
        failures = list(validators[kind].iter_errors(value))
        for error in failures:
            errors.append(f"{path}: {error.json_path} {error.message}")
        return None if failures else value

    folder = ROOT / "catalog" / name
    site = check(folder / "site.json", "site")
    if site is not None and site["name"] != name:
        errors.append(f"site.json: expected name {name}")
    check(folder / "design.json", "design")

    sections = {}
    shots = set()
    for path in sorted((folder / "sections").glob("*.json")):
        section = check(path, "section")
        if section is not None:
            sections[path.name] = (section["i"], section["type"])
            shots.update(section["shots"])
    for path in sorted((folder / "sections").glob("[0-9]*@[0-9]*.png")):
        if path.relative_to(folder).as_posix() not in shots:
            errors.append(f"{path}: capture missing from section records")
    indices = {index for index, _ in sections.values()}
    triggers = set()
    for path in sorted((folder / "motion").glob("*.json")):
        motion = check(path, "motion")
        if motion is not None:
            triggers.add(motion["trigger"])
            if motion["section"] is not None and motion["section"] not in indices:
                errors.append(f"{path}: unknown section {motion['section']}")

    catalog = check(folder.parent / "catalog.json", "catalog")
    if catalog is None:
        return errors
    entries = [entry for entry in catalog["sites"] if entry["name"] == name]
    if len(entries) != 1:
        errors.append(f"catalog.json: expected one entry for {name}, found {len(entries)}")
        return errors
    if sorted(entries[0]["motion"]) != sorted(triggers):
        errors.append(f"catalog.json: {name} motion triggers do not match its motion files")
    types = entries[0]["sections"]
    if not types:
        errors.append(f"catalog.json: {name} must list its sections")
    expected = {f"{i:02d}-{kind}.json": (i, kind) for i, kind in enumerate(types)}
    for file, identity in expected.items():
        if file not in sections:
            errors.append(f"sections/{file}: missing or invalid section")
        elif sections[file] != identity:
            errors.append(f"sections/{file}: index or type differs from catalog.json")
    for file in sorted(sections.keys() - expected.keys()):
        errors.append(f"sections/{file}: absent from catalog.json")
    return errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name")
    args = parser.parse_args()
    try:
        problems = findings(args.name)
    except (OSError, ValueError) as exc:
        parser.exit(1, f"Cannot validate record: {exc}\n")
    if problems:
        parser.exit(1, "\n".join(problems) + "\n")
    print(f"Record {args.name} valid")
