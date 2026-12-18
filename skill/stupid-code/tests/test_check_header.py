import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from check_header import findings  # noqa: E402


def module(body):
    return "\n".join(["/*", *body, "*/", "", "export { x };"])


class HeaderTest(unittest.TestCase):
    def test_boundary(self):
        self.assertEqual(findings(module(["x" * 115] + [""] * 11)), [])

    def test_count_includes_blanks(self):
        self.assertIn("13 body lines", findings(module(["role"] + [""] * 12))[0])

    def test_width(self):
        self.assertIn("116 columns", findings(module(["x" * 116]))[0])

    def test_indent(self):
        self.assertIn("space indentation", findings(module(["  \tstage"]))[0])
        self.assertEqual(findings(module(["    stage"])), [])

    def test_checks_only_selected_header(self):
        self.assertEqual(findings(module(["role"]) + "\n" + "x" * 130), [])

    def test_malformed_header(self):
        for source in ["", "/* role */", "\n/*\nrole\n*/", "/*\nrole"]:
            self.assertTrue(findings(source))
