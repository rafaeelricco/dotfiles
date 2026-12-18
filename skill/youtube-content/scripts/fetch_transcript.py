#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["youtube-transcript-api>=1.2.3,<2"]
# ///
# Adapted from Hermes Agent (MIT, Copyright (c) 2025 Nous Research).
"""Fetch a transcript as JSON with language, segments, counts and full text.
--timestamps adds timestamped_text. --text-only prints just the selected text.
"""

import argparse
import json
import re
import sys
from urllib.parse import parse_qs, urlsplit


def extract_video_id(value: str) -> str:
    value = value.strip()
    pattern = r"[A-Za-z0-9_-]{11}"
    if re.fullmatch(pattern, value):
        return value
    url = urlsplit(value if "://" in value else "https://" + value)
    if url.scheme not in ("http", "https") or url.username is not None or "\\" in url.netloc:
        raise ValueError(value)
    ids = parse_qs(url.query, keep_blank_values=True).get("v", [])
    if len(ids) > 1:
        raise ValueError(value)
    parts = url.path.strip("/").split("/")
    candidate = ""
    if url.hostname == "youtu.be" and len(parts) == 1:
        candidate = parts[0]
    elif url.hostname in {"youtube.com", "www.youtube.com", "m.youtube.com"}:
        if parts == ["watch"]:
            candidate = ids[0] if ids else ""
        elif len(parts) == 2 and parts[0] in {"shorts", "embed", "live"}:
            candidate = parts[1]
    if not re.fullmatch(pattern, candidate):
        raise ValueError(value)
    return candidate


def format_timestamp(seconds: float) -> str:
    """Convert seconds to HH:MM:SS or MM:SS format."""
    total = int(seconds)
    h, remainder = divmod(total, 3600)
    m, s = divmod(remainder, 60)
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


class MissingTranscript(ValueError):
    """No usable track in the permitted languages."""


def fetch_track(api, video_id, languages=(), fallback=True):
    """Try each permitted track once, preserving provider order within a language."""
    tracks = list(api.list(video_id))
    if not tracks:
        raise MissingTranscript("no_tracks")
    if languages:
        priority = {code: i for i, code in enumerate(dict.fromkeys(languages))}
        if not fallback:
            tracks = [t for t in tracks if t.language_code in priority]
        if not tracks:
            raise MissingTranscript("no_matching_language")
        tracks.sort(key=lambda t: priority.get(t.language_code, len(priority)))
    for track in tracks:
        result = track.fetch()
        if any(segment.text.strip() for segment in result):
            return result
    raise MissingTranscript("empty_track")


def fetch_transcript(video_id: str, languages: list | None = None):
    """Keep the segment-list interface for Python callers."""
    from youtube_transcript_api import YouTubeTranscriptApi

    return fetch_track(YouTubeTranscriptApi(), video_id, languages or ["en"], fallback=not languages).to_raw_data()


def main(argv=None):
    parser = argparse.ArgumentParser(description="Fetch YouTube transcript as JSON")
    parser.add_argument("url", help="YouTube URL or video ID")
    parser.add_argument("--language", "-l", help="Allowed language codes in preference order (e.g. en,tr)")
    parser.add_argument("--fallback", action="store_true",
                        help="Allow other languages after the requested ones. Default without -l: English, then any")
    parser.add_argument("--timestamps", "-t", action="store_true",
                        help="Include timestamped text in output")
    parser.add_argument("--text-only", action="store_true",
                        help="Output plain text instead of JSON")
    args = parser.parse_args(argv)

    try:
        video_id = extract_video_id(args.url)
    except ValueError:
        parser.error("supply a YouTube video URL or an 11-character video ID")
    languages = ["en"] if args.language is None else [code.strip() for code in args.language.split(",")]
    if not all(languages):
        parser.error("supply nonempty language codes")

    try:
        from youtube_transcript_api import YouTubeTranscriptApi
    except ImportError:
        print("Missing youtube-transcript-api. Run this script with uv run.", file=sys.stderr)
        return 1

    try:
        track = fetch_track(YouTubeTranscriptApi(), video_id, languages,
                            fallback=args.fallback or args.language is None)
    except Exception as error:
        message = {"error": str(error), "type": type(error).__name__}
        print(json.dumps(message), file=sys.stderr if args.text_only else sys.stdout)
        return 1

    full_text = " ".join(segment.text for segment in track)
    if args.timestamps:
        timestamped = "\n".join(f"{format_timestamp(s.start)} {s.text}" for s in track)
    if args.text_only:
        print(timestamped if args.timestamps else full_text)
        return 0

    result = {
        "video_id": video_id,
        "language": track.language_code,
        "segments": track.to_raw_data(),
        "segment_count": len(track),
        "duration": format_timestamp(track[-1].start + track[-1].duration),
        "full_text": full_text,
    }
    if args.timestamps:
        result["timestamped_text"] = timestamped
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
