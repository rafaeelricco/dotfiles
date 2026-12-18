import io
import json
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

from youtube_transcript_api import FetchedTranscript, FetchedTranscriptSnippet, IpBlocked, TranscriptsDisabled

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import collect_transcripts as batch
import fetch_transcript as single


VIDEO = "a_b-cDEf012"


def track(code, text="início"):
    result = FetchedTranscript([FetchedTranscriptSnippet(text, 3723, 2)], VIDEO, code, code, False)
    return Mock(language_code=code, fetch=Mock(return_value=result))


class SingleTest(unittest.TestCase):
    def setUp(self):
        patcher = patch("youtube_transcript_api.YouTubeTranscriptApi")
        self.api = patcher.start().return_value
        self.addCleanup(patcher.stop)

    def run_cli(self, *args, expected=0):
        stdout, stderr = io.StringIO(), io.StringIO()
        with redirect_stdout(stdout), redirect_stderr(stderr):
            code = single.main([VIDEO, *args])
        self.assertEqual(code, expected, stdout.getvalue() + stderr.getvalue())
        return stdout.getvalue(), stderr.getvalue()

    def test_both_helpers_validate_the_entire_input(self):
        good = [VIDEO, f"youtu.be/{VIDEO}?t=2", f"https://www.youtube.com/watch?list=x&v={VIDEO}",
                *(f"https://m.youtube.com/{kind}/{VIDEO}" for kind in ("shorts", "live", "embed"))]
        bad = ["", VIDEO + "1", f"https://other.test/watch?v={VIDEO}", f"https://youtu.be/{VIDEO}1",
               f"https://youtube.com/watch?v={VIDEO}&v={VIDEO}", f"youtube.com/watch?v={VIDEO}&v=",
               f"https://youtu.be/{VIDEO}/extra", f"ftp://youtube.com/shorts/{VIDEO}",
               rf"https://other.test\@youtube.com/watch?v={VIDEO}",
               f"https://youtu.be/{VIDEO}?v=a&v=b", f"https://youtube.com/shorts/{VIDEO}?v=a&v=b"]
        for parse in (batch.parse_id, single.extract_video_id):
            for value in good:
                with self.subTest(parse=parse, value=value):
                    self.assertEqual(parse(value), VIDEO)
            for value in bad:
                with self.subTest(parse=parse, value=value), self.assertRaises(ValueError):
                    parse(value)

    def test_invalid_url_never_calls_provider(self):
        with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
            single.main([f"https://other.test/watch?v={VIDEO}"])
        self.assertEqual(error.exception.code, 2)
        self.api.list.assert_not_called()

    def test_only_non_english_track_includes_language_and_segments(self):
        self.api.list.return_value = [track("pt")]
        result = json.loads(self.run_cli("--timestamps")[0])
        self.assertEqual(result, dict(video_id=VIDEO, language="pt", segment_count=1, duration="1:02:05",
                                      full_text="início", timestamped_text="1:02:03 início",
                                      segments=[dict(text="início", start=3723, duration=2)]))
        self.api.list.assert_called_once_with(VIDEO)

    def test_default_prefers_english_and_explicit_order_wins(self):
        self.api.list.return_value = [track("pt"), track("en")]
        self.assertEqual(json.loads(self.run_cli()[0])["language"], "en")
        self.assertEqual(json.loads(self.run_cli("-l", "de, pt, en")[0])["language"], "pt")

    def test_explicit_request_is_strict_unless_fallback_allowed(self):
        other = track("pt")
        self.api.list.return_value = [other]
        self.assertIn("language", json.loads(self.run_cli("-l", "tr", expected=1)[0])["error"])
        other.fetch.assert_not_called()
        self.assertEqual(json.loads(self.run_cli("-l", "tr", "--fallback")[0])["language"], "pt")

    def test_empty_preferred_track_tries_next_once(self):
        first, second = track("en", " "), track("pt")
        self.api.list.return_value = [second, first]
        self.assertEqual(json.loads(self.run_cli()[0])["language"], "pt")
        self.api.list.assert_called_once_with(VIDEO)
        first.fetch.assert_called_once_with()
        second.fetch.assert_called_once_with()

    def test_no_track_empty_track_and_disabled_are_distinct(self):
        self.api.list.side_effect = [[], [track("en", " ")], TranscriptsDisabled(VIDEO)]
        messages = [json.loads(self.run_cli(expected=1)[0])["error"] for _ in range(3)]
        self.assertIn("no_tracks", messages[0])
        self.assertIn("empty_track", messages[1])
        self.assertIn("disabled", messages[2].lower())

    def test_block_stops_before_fallback_and_keeps_text_stdout_empty(self):
        first, other = track("en"), track("pt")
        first.fetch.side_effect = IpBlocked(VIDEO)
        self.api.list.return_value = [first, other]
        stdout, stderr = self.run_cli("--text-only", expected=1)
        self.assertEqual(stdout, "")
        self.assertTrue(stderr)
        other.fetch.assert_not_called()

    def test_python_callers_still_get_a_segment_list(self):
        self.api.list.return_value = [track("pt")]
        self.assertEqual(single.fetch_transcript(VIDEO, ["pt"]), [dict(text="início", start=3723, duration=2)])

    def test_plain_text_and_timestamp_switch(self):
        pt = track("pt")
        pt.fetch.return_value.snippets.insert(0, FetchedTranscriptSnippet("a", 0, 2))
        self.api.list.return_value = [pt]
        self.assertEqual(self.run_cli("--text-only"), ("a início\n", ""))
        self.assertEqual(self.run_cli("--text-only", "-t"), ("0:00 a\n1:02:03 início\n", ""))
