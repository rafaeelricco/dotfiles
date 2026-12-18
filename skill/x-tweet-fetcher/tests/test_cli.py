import json

import pytest

from xtf.backends.nitter import NitterBackend
from xtf.cli import main
from xtf.exceptions import BackendUnavailable
from xtf.models import Tweet

CASES = [
    ("--article", "Cannot parse Article URL or ID: bad"),
    ("--list", "Cannot parse List URL or ID: bad"),
]


@pytest.mark.parametrize(("flag", "message"), CASES)
@pytest.mark.parametrize("extra", ([], ["--pretty"]))
def test_invalid_browser_input_emits_json(flag, message, extra, capsys):
    with pytest.raises(SystemExit) as exc:
        main([flag, "bad", "--lang", "en", *extra])

    captured = capsys.readouterr()
    assert exc.value.code == 1
    assert json.loads(captured.out) == {
        "error": message,
        "error_code": "invalid_input",
    }
    assert captured.err == ""


@pytest.mark.parametrize(("flag", "message"), CASES)
def test_invalid_browser_input_preserves_text_only_stderr(flag, message, capsys):
    with pytest.raises(SystemExit) as exc:
        main([flag, "bad", "--lang", "en", "--text-only"])

    captured = capsys.readouterr()
    assert exc.value.code == 1
    assert captured.out == ""
    assert captured.err == f"Error: {message}\n"


@pytest.mark.parametrize(
    ("args", "status"),
    [
        (["--monitor", "@alice", "--user", "alice"], 1),
        (["--monitor", "@alice", "--timeout", "0"], 2),
    ],
)
def test_usage_failure_has_no_json(args, status, capsys):
    with pytest.raises(SystemExit) as exc:
        main(args)
    captured = capsys.readouterr()
    assert exc.value.code == status
    assert captured.err
    assert not captured.out


def test_monitor_reports_only_urls_after_baseline(monkeypatch, tmp_path, capsys):
    monkeypatch.setenv("XTF_CACHE_DIR", str(tmp_path))
    tweets = [Tweet(author="@bob", tweet_id="1")]
    monkeypatch.setattr(NitterBackend, "search", lambda self, query, limit: tweets)

    def poll(status):
        with pytest.raises(SystemExit) as exc:
            main(["--monitor", "@alice", "--backend", "nitter", "--lang", "en"])
        assert exc.value.code == status
        return capsys.readouterr()

    first = poll(0)
    assert "baseline" in first.err
    assert json.loads(first.out) == {
        "username": "alice",
        "known_count": 1,
        "new_mentions": [],
        "is_baseline": True,
    }
    tweets.append(Tweet(author="@carol", tweet_id="2"))
    update = json.loads(poll(1).out)
    assert update["is_baseline"] is False
    assert [item["url"] for item in update["new_mentions"]] == ["https://x.com/carol/status/2"]
    assert json.loads(poll(0).out)["new_mentions"] == []


def test_monitor_backend_failure_leaves_no_baseline(monkeypatch, tmp_path, capsys):
    def unavailable(self, query, limit):
        raise BackendUnavailable("offline")

    monkeypatch.setattr(NitterBackend, "search", unavailable)
    monkeypatch.setenv("XTF_CACHE_DIR", str(tmp_path))
    with pytest.raises(SystemExit) as exc:
        main(["--monitor", "@alice", "--backend", "nitter"])
    captured = capsys.readouterr()
    assert exc.value.code == 2
    assert "offline" in captured.err
    assert not captured.out
    assert not list(tmp_path.iterdir())


def test_browser_does_not_implement_general_search(capsys):
    with pytest.raises(SystemExit) as exc:
        main(["--backend", "browser", "--search", "topic"])
    assert exc.value.code == 1
    result = json.loads(capsys.readouterr().out)
    assert result["error_code"] == "all_backends_failed"
    assert set(result["error_causes"]) == {"browser"}
