---
name: x-tweet-fetcher
description: >
  Fetch tweets, replies, timelines, searches, Lists, and Articles from X
  without login or API keys.
disable-model-invocation: true
---

# X Tweet Fetcher

Fetch tweets from X/Twitter without authentication.

## Feature Overview

| Feature          | Command                            | Dependencies                 |
| ---------------- | ---------------------------------- | ---------------------------- |
| Single tweet     | `xtf --url <tweet_url>`            | None (zero deps)             |
| Reply threads    | `xtf --url <tweet_url> --replies`  | Nitter or browser            |
| User timeline    | `xtf --user <username> --limit 50` | Nitter or browser            |
| Search           | `xtf --search "<query>"`           | Nitter                       |
| User profile     | `xtf --user-info <username>`       | None (zero deps)             |
| X List           | `xtf --list <list_url_or_id>`      | Browser (Camofox/Playwright) |
| X Article        | `xtf --article <url_or_id>`        | Browser (Camofox/Playwright) |
| Mentions monitor | `xtf --monitor @<username>`        | Nitter or browser            |

`xtf` is on PATH only after `pip install <skill-dir>`. Otherwise run
`python3 <skill-dir>/scripts/fetch_tweet.py`, which takes the same flags and
prints the same JSON.

## Basic Usage (Zero Dependencies)

```bash
# JSON output (default)
xtf --url https://x.com/user/status/1234567890

# Human-readable
xtf --url https://x.com/user/status/1234567890 --text-only

# Output covers: text, author, stats (likes/retweets/views), media URLs,
# quoted tweets, and full article text for tweet-embedded articles.
```

Human-readable text defaults to Chinese: `--text-only` labels and the `error`
and `warning` strings. Add `--lang en` (or set `XTF_LANG=en`) for English;
the `--search` and `--user-info` text-only labels stay Chinese either way.

## Timeline / Search / Replies (Nitter)

```bash
export XTF_NITTER=http://127.0.0.1:8788   # your instance; comma-separate for failover
xtf --user elonmusk --limit 20
xtf --search "openclaw" --limit 10
xtf --url https://x.com/user/status/123 --replies
```

Backend selection: `--backend auto` (default, Nitter first then browser), `--backend nitter`, `--backend browser`.

If the search route returns a challenge but a public mirror's profile loads, paginate the profile and `/<handle>/with_replies` using the rendered **Load more** links. Save each page before advancing and deduplicate across tabs by status ID. Stop after consecutive pages return no new IDs: a pinned post can recur under fresh cursors. Compare the union with the mirror's displayed count; report a mismatch as a coverage gap, not as proof of deleted posts or complete history. Check blank bodies for embedded X Articles.

## Lists & Articles (Browser)

```bash
# Camofox running on localhost:9377 (default), or:
export XTF_BROWSER=playwright

xtf --list https://x.com/i/lists/1455045069516357634 --limit 30
xtf --article https://x.com/i/article/2011779830157557760
```

Note: full X Article text requires X login; without it you get title + public preview (`is_partial: true`).

## Mentions Monitor (cron-friendly)

```bash
xtf --monitor @yourhandle
# exit 0 = no new mentions, 1 = new mentions found
# exit 2 = setup/backend error → stderr only, not CLI JSON (see Error Handling)
# First run builds a baseline silently; later runs report only new URLs.
```

## Error Handling for Agents

Branch on **CLI JSON** from `xtf` / `python3 <skill-dir>/scripts/fetch_tweet.py` only (this skill is the agent surface).

**Exception — `--monitor` setup/backend failure:** exit `2`, human message on stderr, **no** JSON envelope (no `error` / `error_code`). Branch on exit code + stderr for that path only. Baseline / new-mentions success still emit JSON when not `--text-only` (exit 0 / 1).

Keys on failure:

- `error` — human message
- `error_code` — stable machine code (below)
- `error_causes` — optional per-backend map; present when `error_code` is `all_backends_failed`

`error_code` values:
`invalid_input` · `not_found` · `rate_limited` · `upstream_down` · `backend_unavailable` · `all_backends_failed`

Python library `XtfError.to_dict()` uses different keys (`code` / `message` / `causes`). Agents calling the library API must not assume CLI key names.
