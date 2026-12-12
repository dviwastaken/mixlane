# Mixlane

Review multi-track clips (ShadowPlay, OBS, ...) with **every audio track playing at once**,
each with its own volume, then export a mixed copy that fits a size limit.

- **Mixer**: one fader per track (0-200 %), mute, solo, level meters. What you hear is what gets exported.
- **Tabs and library**: several clips open in tabs, root folders, search, sort by name / date / rating,
  rating 0-10, autoplay next/previous, playback speed, fullscreen with the mixer still reachable.
- **Export** (ffmpeg): trim by start/end, three modes
  - *Size*: aims for a target size (10/25/50/100 MB presets); optional two-pass for x264
  - *Quality*: constant quality
  - *Keep video*: copy the video stream untouched, only the audio is mixed
  - progress and cancel, hardware encoders when present (NVENC / QSV / AMF), loudness normalisation,
    muted tracks skipped, result copied to the clipboard as a file
- **Playback fix**: a codec the browser cannot decode (HEVC/AV1) gets a 720p H.264 preview in one click.
- **Shortcuts** you can rebind (12 actions), mouse-wheel steps on sliders, English and Turkish.

## Run

Requirements: Node 20+, ffmpeg and ffprobe on `PATH` (the app can install them with winget), a Chromium based browser.

```powershell
npm start            # serves http://127.0.0.1:47890 and opens it
npm run desktop      # same UI in an Electron window (needs `npm install`)
npm test
```

Settings, ratings and the library roots live in `%APPDATA%\mixlane`. Temporary files (extracted tracks,
clipboard exports) live in `%TEMP%\mixlane` and are pruned automatically.

## How it works

```
src/core      pure logic, shared by server, UI and tests
              time parsing, mix graph, export plan, bitrate maths, playlist, key bindings
src/server    local HTTP server (127.0.0.1 only)
              ffprobe, track extraction cache, export jobs, library, native dialogs
public        UI, plain ES modules, no build step
electron      thin desktop shell
```

- A browser exposes a single audio track of a container, so each track is decoded once to its own
  Opus file (cached) and played by its own `<audio>` element through a Web Audio gain. The `<video>`
  element is the clock; tracks are re-synced whenever they drift more than 150 ms.
- The exported mix is one `-filter_complex`:
  `[0:a:0]volume=1[a0];[0:a:1]volume=0.5[a1];[a0][a1]amix=inputs=2:normalize=0[m];[m]alimiter=...[mixedaudio]`.
  The limiter runs once after the sum so boosted or stacked tracks do not clip.
- Size mode computes `(target bits / duration - audio bits) / 1000` kbps and adds `-maxrate`/`-bufsize`.
  Single-pass results land near the target, not exactly on it; turn on two-pass when it matters.

## Security model

The server binds to loopback, checks the `Host` header, and requires a per-launch token on every API and
media request. It only serves video files that sit under a library root or that you opened yourself.
Output files are never allowed to overwrite their source.

## Known limits

- Windows first: file dialogs, clipboard-as-file and Recycle Bin use PowerShell. Elsewhere, type paths by hand.
- Dropping files from Explorer onto the page works in the Electron window; in a browser it can only match
  files that are already in the library (browsers hide real paths).
- The mix per clip (fader positions) is not remembered between sessions.
