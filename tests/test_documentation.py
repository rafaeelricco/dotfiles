"""Keep published installation instructions aligned with the CLI contract."""
import json
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[1]
GUIDES = ("README.md", "docs/setup.md", "scripts/windows/README.md", "docs/deployment.md")


def headings(text):
    result = set()
    for title in re.findall(r"^#{1,6}\s+(.+?)\s*$", text, re.MULTILINE):
        title = title.lower().replace("`", "")
        title = re.sub(r"[^\w\s-]", "", title)
        result.add(re.sub(r"\s", "-", title))
    return result


class Documentation(unittest.TestCase):
    def test_relative_links_and_anchors_resolve(self):
        for name in GUIDES:
            document = ROOT / name
            for link in re.findall(r"\[[^\]]*\]\(([^)]+)\)", document.read_text()):
                if re.match(r"[a-zA-Z][\w+.-]*:", link):
                    continue
                path, _, anchor = link.partition("#")
                target = (document.parent / path).resolve() if path else document
                with self.subTest(document=name, link=link):
                    self.assertTrue(target.exists(), "broken documentation link")
                    if anchor and target.is_file() and target.suffix == ".md":
                        self.assertIn(anchor, headings(target.read_text()))

    def test_current_install_examples_do_not_use_retired_flags_or_raw_urls(self):
        removed = re.compile(r"(?<!\w)(?:--(?:yes|override|local|dir|skills)|-(?:Yes|Override|Local|Dir|Skills))\b")
        for name in GUIDES:
            text = (ROOT / name).read_text()
            for language, block in re.findall(r"```([^\n]*)\n(.*?)```", text, re.DOTALL):
                if language.strip() not in ("bash", "powershell", "sh", "shell"):
                    continue
                if re.search(r"(?:r1cco\.com/(?:skills|dotfiles)|(?:scripts/)?(?:install|update|uninstall)\.(?:sh|ps1))", block):
                    with self.subTest(document=name, block=block):
                        self.assertIsNone(removed.search(block))
                        self.assertNotIn("raw.githubusercontent.com/rafaeelricco/dotfiles/main/", block)

    def test_aside_skill_frontmatter(self):
        for path in (ROOT / "skill").glob("*/SKILL.md"):
            header = path.read_text(encoding="utf-8").split("\n---", 1)[0]
            with self.subTest(skill=path.parent.name):
                fields = dict(re.findall(r"^(name|description): (.+)$", header, re.M))
                self.assertEqual(json.loads(fields["name"]), path.parent.name)
                description = json.loads(fields["description"])
                self.assertIsInstance(description, str)
                self.assertTrue(description.strip())

    def test_named_skills_are_available_in_selective_installs(self):
        skills = {path.parent.name: path for path in (ROOT / "skill").glob("*/SKILL.md")}
        # Match explicit skill references in entry points, including conditional calls.
        mention = re.compile(r"(`|\*\*)([a-z0-9-]+)\1\s+(?:principle\s+)?skill\b")
        for name, path in skills.items():
            _, header, body = path.read_text().split("---", 2)
            requires = re.search(r"^requires:(.*)$", header, re.M)
            direct = set(requires.group(1).split()) if requires else set()
            for dep in direct:
                with self.subTest(skill=name, companion=dep):
                    self.assertIn(dep, skills, "Fix the missing companion in requires")
            for dep in sorted({target for _, target in mention.findall(body)} - {name}):
                with self.subTest(skill=name, reference=dep):
                    self.assertIn(dep, skills, "Replace the missing skill with a local rule or an installed skill")
                    self.assertIn(dep, direct, "Declare this companion in requires")

    def test_guides_describe_shared_contract(self):
        setup = (ROOT / "docs/setup.md").read_text()
        for name in ("DOTFILES_HOME", "install-state", "--dry-run", "-DryRun", "-SkipTerminal",
                     "local-install-state", "DOTFILES_DIR"):
            self.assertIn(name, setup)
        self.assertIn("Upgrade from the legacy clone installer", setup)
        self.assertIn("preserves the existing profile", (ROOT / "scripts/windows/README.md").read_text())
        readme = (ROOT / "README.md").read_text()
        self.assertIn("https://r1cco.com/skills/verify", readme)
        self.assertIn("docs/deployment.md", readme)
        for skill_md in (ROOT / "skill").glob("*/SKILL.md"):
            frontmatter = skill_md.read_text(encoding="utf-8").split("\n---", 1)[0]
            requires = re.search(r"^requires:(.*)$", frontmatter, re.M)
            if not requires:
                continue
            for name in [skill_md.parent.name, *requires.group(1).split()]:
                self.assertIn("`" + name + "`", setup)


if __name__ == "__main__":
    unittest.main()
