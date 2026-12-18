---
name: youtube-content
description: >
  Summarize, transcribe, or reformat a YouTube video. When the user supplies
  a list of videos, collect their timestamped transcripts into a persistent
  local corpus and report coverage for each video.
license: MIT (adapted from Hermes Agent, Copyright (c) 2025 Nous Research)
---

# YouTube Content Tool

## Setup

The helper declares its dependency inline (PEP 723), so `uv run` builds an
isolated environment on first use. Needs [uv](https://docs.astral.sh/uv/).
Without uv, install the dependencies listed at the top of the selected script into a Python 3.10+ virtualenv and replace
`uv run` with that environment's `python3` below.

## Single-video workflow

`<skill-dir>` contains this SKILL.md. Both helpers accept an 11-character video
ID, a YouTube watch, shorts, embed or live URL, or a youtu.be link.

```bash
uv run "<skill-dir>/scripts/fetch_transcript.py" --timestamps -- "URL"
uv run "<skill-dir>/scripts/fetch_transcript.py" --language tr,en --fallback --timestamps -- "URL"
uv run "<skill-dir>/scripts/fetch_transcript.py" --text-only -- "URL"
```

1. **Fetch** JSON with `--timestamps`. By default the helper prefers English,
   then any nonempty track. Use `--language` for an ordered list of allowed
   codes. Add `--fallback` only when other languages are acceptable.
2. **Check** the exit status before transforming anything. On success, use
   `language` to identify the actual track and note any fallback. Use
   `timestamped_text` or `segments` for timing. Reserve `--text-only` for
   pipelines that need no metadata.
3. **Chunk** transcripts over about 50,000 characters into 40,000-character
   chunks with 2,000 characters of overlap. Summarize each before merging.
4. **Transform** into the requested format, defaulting to a summary. See
   [output formats](references/output-formats.md) for examples and limits.
5. **Verify** coherence, timestamps and coverage against the transcript.

## Single-video errors

On failure, report the error from JSON or stderr. A provider block stops
collection. Distinguish disabled subtitles, private or unavailable videos,
no tracks, no matching language and empty tracks. For disabled transcripts,
suggest checking subtitles on the video page. For a private or unavailable
video, ask the user to verify the URL. Never treat an error as transcript
text or retry the same request to change languages.

## Collect a supplied list of videos

Run the batch helper once with all supplied video URLs or IDs, including
duplicates. Use the user's output directory when given. Otherwise let the
helper choose the corpus and report its absolute path.

```bash
uv run "<skill-dir>/scripts/collect_transcripts.py" -- URL1 URL2 URL3
uv run "<skill-dir>/scripts/collect_transcripts.py" --output CORPUS -- URL1 URL2
uv run "<skill-dir>/scripts/collect_transcripts.py" --output CORPUS
uv run "<skill-dir>/scripts/collect_transcripts.py" --output CORPUS --retry
```

Use the third form to resume pending work. Use the fourth when the user asks
to try failed collection again. A provider block pauses the corpus until that
explicit retry. Report saved/unique videos, each unresolved ID and reason,
and any invalid inputs. Link the corpus. If a transformation was requested,
use the saved transcripts and identify its coverage.
