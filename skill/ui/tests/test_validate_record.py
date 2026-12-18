"""Offline catalog checks. Run with a Python installation that includes jsonschema."""

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


UI = Path(__file__).resolve().parents[1]


class RecordTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.script = self.root / "scripts" / "validate_record.py"
        self.script.parent.mkdir()
        shutil.copy(UI / "scripts" / self.script.name, self.script)
        shutil.copytree(UI / "schemas", self.root / "schemas")
        self.site = self.root / "catalog/example"
        self.entry = dict(name="example", url="https://example.com", captured="2026-01-01",
                          kind="place", summary="Shop", use_when=["Storefront"])
        self.write("site.json", dict(self.entry, character="Quiet", widths=[1440, 390], problems=[]))
        self.entry.update(path="example/", sections=["hero"], motion=[])
        self.catalog()
        self.section = dict(i=0, type="hero", hero_form="photo", why="Photo", layout="Wide",
                            boxes=[], shots=["sections/00@1440.png"], evidence="Photo")
        self.write("sections/00-hero.json", self.section)
        palette = {role: dict(hex="#111111", evidence="Photo")
                   for role in ("bg", "surface", "ink", "muted", "accent", "border")}
        self.design = dict(colors=palette, colors_dark=None, type={}, fonts=[], spacing={},
                           radius={}, shadows=[], components={})
        self.write("design.json", self.design)

    def write(self, name, data):
        file = self.site / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(json.dumps(data), encoding="utf-8")

    def catalog(self):
        self.write("../catalog.json", dict(version=1, sites=[self.entry]))

    def check(self, *errors, name="example"):
        result = subprocess.run(
            [sys.executable, "-I", str(self.script), name], text=True, capture_output=True
        )
        self.assertEqual(result.returncode, int(bool(errors)), result.stdout + result.stderr)
        self.assertNotIn("Traceback", result.stderr)
        for error in errors:
            self.assertIn(error, result.stderr.replace("\\", "/"))

    def test_valid_record_without_motion(self):
        self.check()

    def test_collects_schema_errors_and_exits_unsuccessfully(self):
        self.write("motion/wrong.json", {})
        self.write("site.json", {"captured": "2026-02-30"})
        self.write("sections/00-hero.json", dict(self.section, why=False))
        self.write("design.json", {})
        self.check("motion/wrong.json", "site.json", "captured", "sections/00-hero.json", "design.json")

    def test_recorded_motion_matches_catalog(self):
        self.entry["motion"] = ["hover"]
        self.catalog()
        self.check("motion")
        self.write("motion/link.json", dict(id="link", trigger="hover", section=0, what="Fade",
                                            frames=["motion/hover-1/01.png"], evidence="Link"))
        self.check()

    def test_motion_measurements_and_section_reference(self):
        self.entry["motion"] = ["hover"]
        self.catalog()
        motion = dict(id="link", trigger="hover", section=None, what="Fade", frames=[], evidence="Link")
        self.write("motion/link.json", dict(motion, duration=None))
        self.check("why")
        self.write("motion/link.json", dict(motion, easing=None, why=" "))
        self.check("why")
        self.write("motion/link.json", dict(motion, duration=None, why="Timing unavailable"))
        self.check()
        self.write("motion/link.json", dict(motion, section=1))
        self.check("motion/link.json", "section")

    def test_each_capture_needs_a_section_even_if_catalog_omits_it(self):
        (self.site / "sections/01@390.png").touch()
        self.check("01@390.png")
        self.section["shots"].append("sections/01@390.png")
        self.write("sections/00-hero.json", self.section)
        self.check()

    def test_rejects_wrong_site_name(self):
        site = json.loads((self.site / "site.json").read_text(encoding="utf-8"))
        self.write("site.json", dict(site, name="other"))
        self.check("site.json", "name")

    def test_missing_first_or_later_section(self):
        self.entry["sections"].append("footer")
        self.catalog()
        self.check("01-footer.json")
        (self.site / "sections/00-hero.json").unlink()
        self.check("00-hero.json", "01-footer.json")

    def test_rejects_stale_or_mislabelled_sections(self):
        self.write("sections/00-hero.json", dict(self.section, i=2))
        self.write("sections/01-footer.json", dict(self.section, i=1, type="footer"))
        self.check("00-hero.json", "01-footer.json")

    def test_empty_section_list(self):
        self.entry["sections"] = []
        self.catalog()
        (self.site / "sections/00-hero.json").unlink()
        self.check("sections")

    def test_missing_catalog_entry(self):
        self.write("../catalog.json", dict(version=1, sites=[]))
        self.check("catalog.json", "example")

    def test_invalid_catalog(self):
        self.write("../catalog.json", dict(version=2))
        self.check("catalog.json", "version")

    def test_unreadable_inputs_fail_cleanly(self):
        (self.site / "design.json").write_text("{", encoding="utf-8")
        (self.site / "site.json").unlink()
        self.check("design.json", "site.json")

    def test_rejects_non_slug_before_selecting_record(self):
        self.check("name", name="../example")

    def test_missing_measurements_need_a_reason(self):
        self.design["colors"]["ink"]["hex"] = None
        self.design["fonts"] = [dict(family="A", source=None, fallback="Arial", evidence="Photo")]
        self.design["spacing"]["container"] = dict(px=None, evidence="Photo")
        self.design["components"]["button"] = dict(css={}, crop=None, evidence="Photo")
        self.write("design.json", self.design)
        self.check("ink", "fonts", "container", "button", "why")
        for item in (self.design["colors"]["ink"], self.design["fonts"][0],
                     self.design["spacing"]["container"], self.design["components"]["button"]):
            item["why"] = "Not visible"
        self.write("design.json", self.design)
        self.check()
        self.design["fonts"][0]["why"] = " "
        self.write("design.json", self.design)
        self.check("why")


if __name__ == "__main__":
    unittest.main()
