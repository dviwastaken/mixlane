# Mixlane

Review multi-track clips (ShadowPlay, OBS, ...) with **every audio track playing at once**,
each with its own volume, then export a mixed copy that fits a size limit.

- **Mixer**: one channel strip per track, styled like a mixing desk. Fader (0-200 %), mute, solo and an LED level
  ladder. What you hear is what gets exported.
- **Tabs and library**: several clips open in tabs, library folders, search, sort by name / date / rating,
  minimum rating, rating 0-10, autoplay next/previous, playback speed, fullscreen with the mixer still reachable.
- **Resizable panes**: drag the edge of the library or the mixer (arrow keys work too, double click resets).
  A short mixer switches to one horizontal fader per channel; a narrow window floats the library over the picture.
- **Export** (ffmpeg): trim by start/end, three modes
  - *Size*: aims for a target size (10/25/50/100 MB presets); optional two-pass for x264
  - *Quality*: constant quality
  - *Keep video*: copy the video stream untouched, only the audio is mixed
  - progress and cancel, hardware encoders when present (NVENC / QSV / AMF), loudness normalisation,
    muted tracks skipped, result copied to the clipboard as a file
- **Open from Explorer** (installed app): a desktop shortcut, and *Open with Mixlane* on the right-click menu of video
  files (mp4, m4v, mkv, avi, wmv, mov, webm, mpg, mpeg, ts, m2ts). It does not change your default player. Opening a
  file starts playing it; a second file while Mixlane is running adds a tab to the open window. On Windows 11 the entry is under *Show more options*.
- **Playback fix**: a codec the browser cannot decode (HEVC/AV1) gets a 720p H.264 preview in one click.
- **Shortcuts** you can rebind (12 actions), mouse-wheel steps on sliders, English and Turkish.

## Install

Download `Mixlane-Setup-<version>.exe` from the [Releases](https://github.com/dviwastaken/mixlane/releases) page and run it.
It installs for the current user, no administrator rights needed, and adds a desktop shortcut and the right-click entry. The installer is not code-signed, so Windows
SmartScreen may ask you to confirm (More info, then Run anyway). Mixlane needs ffmpeg; if it is missing the app
offers to install it with winget.

If you only install it on your own machines, fetch it with the GitHub CLI instead of a browser; the file then carries no
internet-origin mark and SmartScreen stays quiet:

```powershell
gh release download v1.3.0 -R dviwastaken/mixlane -p "*.exe"
```

To build the installer yourself: `npm run dist:win` (output in `release/`). The app icon is drawn by
`npm run icon` into `build/icon.png`; the right-click entries are in `build/installer.nsh`.

## Run

Requirements: Node 20+, ffmpeg and ffprobe on `PATH` (the app can install them with winget), a Chromium based browser.

```powershell
npm start            # builds the interface if needed, serves http://127.0.0.1:47890 and opens it
npm run desktop      # same interface in an Electron window (needs `npm install`)
```

The first `npm start` (and the first one after the interface sources change) installs the web dependencies and
builds `web/dist`; you do not have to run `npm run build` yourself.

Settings, ratings and the library folders live in `%APPDATA%\mixlane`. Temporary files (extracted tracks,
clipboard exports) live in `%TEMP%\mixlane` and are pruned automatically.

## Develop

```powershell
npm run dev          # API on :47891 + Vite on http://localhost:5173 with hot reload
npm test             # server and core tests (node --test)
npm run test:web     # interface tests (Vitest, Testing Library)
npm run test:all     # both
npm run build        # production build of the interface into web/dist
```

`npm run dev` starts both processes with one shared token; open the Vite address, not the API's.

## Structure

```
src/core      pure logic, shared by server, interface and tests
              time parsing, mix graph, export plan, bitrate maths, playlist, key bindings
src/server    local HTTP server (127.0.0.1 only)
              ffprobe, track extraction cache, export jobs, library, native dialogs
web           the interface: Vite, React, TypeScript, Tailwind 4, shadcn/ui, zustand
  src/app        what the app does on a user action (open, load, proxy, step) and the keyboard shortcuts
  src/player     MixPlayer, the multi-track audio engine, and the mixing rules
  src/store      stores: data (settings, library, tabs) and view state (busy, banners, dialogs)
  src/components the mixing desk (mx/), export and settings dialogs, shadcn components (ui/)
  src/i18n       English and Turkish dictionaries
electron      thin desktop shell
docs          design direction (design.md) and its working sample
```

`@core/...` imports in the interface resolve to `src/core`, so the interface, the server and the tests share one
implementation of the rules. The server serves `web/dist`, nothing else.

## How it works

- A browser exposes a single audio track of a container, so each track gets its own file once
  (cached; stereo AAC is copied as it is, anything else becomes Opus) and is played by its own `<audio>` element through a Web Audio gain. The `<video>`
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
