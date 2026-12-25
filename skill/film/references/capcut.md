# Edit a local CapCut project

Use this route for an editable timeline on macOS. It works on readable local desktop drafts with `draft_info.json` and a main timeline under `Timelines/`. The tested schema is 360000 / 199.0.0, build 10.0.8-beta1. Treat other builds as unverified. Stop on an unsupported, protected or inconsistent draft. Never change version numbers to force compatibility.

After an upgrade test a disposable edit, save, reopen and restore before working on real footage. CapCut itself can refresh metadata on other projects in its library. For a live test that must leave existing projects byte-identical, use a separate macOS account with an empty local library. Pointing the CLI at a temporary `--root` isolates file tests only. It does not redirect the desktop app. If the app cannot be isolated, run the file tests and report that desktop verification remains open.

## Locate and calibrate

Use the project's exact displayed name. The default library is `~/Movies/CapCut/User Data/Projects/com.lveditor.draft`. Supply `--root <library>` for a different local library. The work directory below is an existing private folder outside CapCut and this skill. Use the same folder throughout. It holds `edit.json`, assets, and the private `.film-capcut/` folder with templates, staged plans, previews and backups. Do not publish it.

```sh
film capcut inspect "Episode"
film capcut templates "Calibration" --work <dir>
```

- Inspect first. Report the actual canvas, fps, media, missing paths, timeline length, tracks and copy discrepancies. Track numbers start at zero and follow the inspector's order. Never guess a project from the folder name or edit another project to find templates.
- For a first assembly use an empty main timeline. In CapCut import every media file into the bin once, including overlays and sound. Keep sources at stable paths. For existing edits go directly to **Revise**.
- Capture templates once per work folder and build from a separate, disposable project in this version of CapCut. Put a plain local video on its timeline. For audio, text or grading add a local audio clip, default text and a custom adjustment layer as needed. Nudge each required adjustment off zero so CapCut saves its resource. Leave other settings at defaults. Avoid groups, speed changes, effects on the footage and keyframes. Save and fully quit CapCut with Cmd+Q. The command reads only the named sample project's timelines. Check the returned track types and adjustment names.
- Keep the user's sources intact. Make a duplicate in CapCut first for work on an important existing project. Only write to a project the user authorized. Never quit an editor with unsaved work on the user's behalf.

## Assemble

Use the transcript and take selection in `footage.md`. Apply a reference with `study.md` if requested. Use `sound.md` for cue timing and levels. Put any rendered graphic, screen recording, animation or 3D shot in a separate stable media file. Import it before planning. A rendered overlay can be moved and trimmed in CapCut. Keep its source for edits inside the graphic.

Write `edit.json` in the work directory. Here a pause is cut from a clip and the second take starts with a punch-in.

```json
{
  "file": "assets/camera.mp4",
  "keep": [
    [0, 2],
    [3, 6]
  ],
  "words": [
    { "word": "Watch", "start": 0.2, "end": 0.7 },
    { "word": "this", "start": 3.1, "end": 3.6 }
  ],
  "zooms": [[1, 1.06], 1.12],
  "captions": true,
  "grade": { "vignetting": 0.1 },
  "tracks": [
    {
      "type": "video",
      "name": "Screen",
      "clips": [{ "file": "assets/demo.mp4", "from": 1, "at": 2.1, "duration": 2 }]
    },
    {
      "type": "audio",
      "name": "Effects",
      "clips": [{ "file": "assets/click.wav", "at": 2.1, "duration": 0.3, "volume": 0.4 }]
    }
  ]
}
```

- Only `file` and `keep` are required. Source times are seconds of the original media. A supplied `fps` must match the draft. The cut planner snaps to whole frames and rejects cuts through words. Review the kept and discarded text.
- Give one constant scale or linear pair per cut in `zooms`. A video overlay can have its own `zoom`. A scale of 1 is the original size. Use the native adjustment names from calibration with values from −1 to 1. Check the grade across cuts and over graphics in CapCut.
- Additional clips use `at` and `duration` in seconds of the finished timeline. Optional `from` selects the source offset. Use the retimed words returned by `plan` to place graphics and cues. Sort clips by time, separate overlapping clips onto different tracks and keep them within the camera edit. Volume is linear. Camera and audio default to 1, overlay audio to 0. Use separate audio tracks for music, narration and individual effects.
- `captions: true` creates one editable text clip per retained word. For phrases omit it and use a `text` track with clips such as `{"at":0.2,"duration":1,"text":"Watch this","y":-0.68}`. Position ranges from −1 to 1.
- Run `film capcut plan "Episode" --work <dir>`. It stages the timeline outside CapCut. Repeat after changing the input. Planning refuses a populated timeline.

## Revise

Read the current project again after a manual save. Select the track and the clip containing the requested time. A correction applies to that clip's full span. For a continuous grade this may cover the entire film. Explain the span before applying. Use one correction at a time. A new plan or revision replaces the previous pending change.

```sh
film capcut inspect "Episode"
film capcut revise "Episode" --work <dir> --track 1 --at 00:01 --set '{"grade":{"vignetting":0}}'
```

Use seconds, mm:ss or hh:mm:ss with optional fractional seconds. For a stutter examine adjacent frames and source offsets. A video or audio patch such as `{"from":3.1}` slips the source while keeping the clip length and timeline position. Recheck every affected word and cue. Other patches include `{"zoom":[1,1.04]}`, `{"volume":0.6}` and `{"text":"New wording"}`. A zoom replaces the clip's scale keys. Only edit a plain text clip or an adjustment already present on that layer. Stop on ambiguous targets, shared material or unsupported timing. Inspect manual changes if the last applied digest differs. Never rebuild a populated draft to fix one clip.

## Preview, apply and recover

1. Run `film capcut preview "Episode" --work <dir>`. A revision previews two seconds either side of the time. Use `--at` to inspect another window. Check the proxy with `film sheet` and listen for seams. FFmpeg approximates native transforms and grading. Text appears as selectable subtitles. Check final typography, opacity, effects, track order and sync inside CapCut.
2. Show what will change. If only a plan or preview was requested, stop here. Once authorized and with CapCut closed, run `film capcut apply "Episode" --work <dir>`. The writer checks the project and media against the plan, backs up every file it touches, updates the existing main timeline copies and duration, and verifies the result. It attempts to roll back on write failure. Never override a conflict. Inspect and stage again.
3. Record the returned backup ID and path. Reopen, review the actual clips and their joins, save, quit and inspect again. Confirm the project reopens, media links work and unrelated changes survived. Report anything unverified. Keep the backup with the work folder.
4. For an authorized rollback quit CapCut and use `film capcut restore "Episode" --work <dir> --backup <id>`. This restores all touched files to that snapshot, including metadata. It also backs up the state it replaces. Check for newer manual changes first. If a crash leaves a lock or inconsistent copies, preserve the files and resolve the interrupted operation before trying another edit.
