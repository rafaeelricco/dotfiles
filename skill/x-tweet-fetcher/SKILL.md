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

| Feature          | Command                            | Dependencies               |
| ---------------- | ---------------------------------- | -------------------------- |
| Single tweet     | `xtf --url <tweet_url>`            | FxTwitter (stdlib)         |
| Reply threads    | `xtf --url <tweet_url> --replies`  | Nitter via HTTP or browser |
| User timeline    | `xtf --user <username> --limit 50` | Nitter via HTTP or browser |
| Search           | `xtf --search "<query>"`           | Nitter via HTTP            |
| User profile     | `xtf --user-info <username>`       | FxTwitter, then Nitter     |
| X List           | `xtf --list <list_url_or_id>`      | Browser + Nitter           |
| X Article        | `xtf --article <url_or_id>`        | Browser on X               |
| Mentions monitor | `xtf --monitor @<username>`        | Nitter or browser search   |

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

For timelines and replies, `--backend auto` tries direct HTTP first. Use `--backend nitter` or `--backend browser` to select one route. The browser opens the first configured Nitter instance. General `--search` has no browser implementation.

If the search route returns a challenge but a public mirror's profile loads, paginate the profile and `/<handle>/with_replies` using the rendered **Load more** links. Save each page before advancing and deduplicate across tabs by status ID. Stop after consecutive pages return no new IDs: a pinned post can recur under fresh cursors. Compare the union with the mirror's displayed count; report a mismatch as a coverage gap, not as proof of deleted posts or complete history. Check blank bodies for embedded X Articles.

## Lists & Articles (Browser)

```bash
# Camofox running on localhost:9377 (default), or:
export XTF_BROWSER=playwright

xtf --list https://x.com/i/lists/1455045069516357634 --limit 30
xtf --article https://x.com/i/article/2011779830157557760
```

X can limit public Article text to a preview. Treat `is_partial: true` as a
warning. The parser estimates completeness from text length.

## Mentions monitor

Run `xtf --monitor @yourhandle`. In auto mode the monitor uses Nitter when
reachable and otherwise searches Google through the browser.

## Error handling for agents

Read the exit status and stdout together in default JSON mode. Keep stderr
separate because even successful requests can log progress.

| Mode    | Exit | Result                                                                                                   |
| ------- | ---- | -------------------------------------------------------------------------------------------------------- |
| Fetch   | 0    | Read the requested data from JSON.                                                                       |
| Fetch   | 1    | Check the JSON failure fields below when present.                                                        |
| Monitor | 0    | No alerts. The first run emits `is_baseline: true`, an empty `new_mentions` list and a notice on stderr. |
| Monitor | 1    | Report only the URLs in a nonempty JSON `new_mentions` list.                                             |
| Monitor | 2    | Check stderr for argument, setup or backend errors.                                                      |

If stdout is empty or contains help text, check usage and stderr before
parsing. Missing or conflicting modes exit 1. Invalid options such as
`--timeout 0` exit 2.

### JSON fetch failure fields

- `error` — human message
- `error_code` — stable machine code (below)
- `error_causes` — optional per-backend map; present when `error_code` is `all_backends_failed`

`error_code` values:
`invalid_input` · `not_found` · `rate_limited` · `upstream_down` · `backend_unavailable` · `all_backends_failed`

Python library `XtfError.to_dict()` uses different keys (`code` / `message` / `causes`). Agents calling the library API must not assume CLI key names.
