# Odeum

A lightweight sound cue player for theatre, built for Linux. It runs locally in your browser and needs only Python 3.

![Odeum cue list with built-in moods](docs/cue-list.png)

## Features

- **One button per cue:** press a cue's Play button to fade out whatever is playing and fade it in; press it again to fade it out
- **Cue list with one-key playback:** press Space to fade out the current cue and fade in the next
- **Fades and loops:** set fade in, fade out, delay, start and stop times per cue
- **Live control:** volume, gradual Softer/Stronger, pause, duck under dialogue, panic stop
- **Layering:** play sound effects over music, or chain cues automatically
- **Three kinds of source:** YouTube links, your own audio files, and 13 synthesized mood beds
- **Music library:** search Kevin MacLeod's catalog at [incompetech.com](https://incompetech.com), preview, and save tracks for offline use
- **Credits:** generates a text file for your programme or poster
- **Show mode:** hides editing controls and the side panel during a performance

## Quick start

```bash
git clone https://github.com/Arpita-Riya/odeum.git
cd odeum
python3 start.py
```

The app opens at `http://localhost:8765`. Do not open `index.html` directly, because YouTube will not play from a local file.

If a cue is silent, allow autoplay with sound for `localhost` in your browser.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Play the next cue |
| `Esc` | Fade everything out |
| `Shift` + `Esc` | Stop everything at once |
| `P` | Pause or resume |
| `D` | Duck (lower the music) |
| `1` to `9`, `0` | Play cue 1 to 10, replacing what is playing; press again to fade it out |

## Show mode

![Show mode with editing controls hidden](docs/show-mode.png)

## Before a performance

- YouTube cues need an internet connection and may show adverts. Local files are more reliable.
- Intensity changes tone and pace for built-in moods only. For other sources, use volume.
- Do a full run-through on the machine and speakers you will use.

## Music rights

This repository contains no recordings. You are responsible for having permission to play the music you add. Library tracks are offered under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and require credit to Kevin MacLeod.
