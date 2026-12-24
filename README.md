# Odeum

A lightweight sound cue player for theatre, built for Linux. It runs locally in your browser and needs only Python 3.

![Odeum cue list with built-in moods](docs/cue-list.png)

## Features

- **Shows and scenes:** keep a separate cue list for each play, split into scenes; create several shows or scenes at once
- **One button per cue:** press a cue's Play button to fade out whatever is playing and fade it in; press it again to fade it out
- **Cue list with one-key playback:** press Space to fade out the current cue and fade in the next
- **Fades and loops:** set fade in, fade out, delay, start and stop times per cue
- **Live control:** volume, gradual Softer/Stronger, pause, duck under dialogue, panic stop
- **Intensity and speed:** an Intensity slider for built-in moods and audio files, and a Speed slider for YouTube cues
- **Layering:** play sound effects over music, or chain cues automatically
- **Three kinds of source:** YouTube links, your own audio files, and 13 synthesized mood beds
- **Music library:** search Kevin MacLeod's catalog at [incompetech.com](https://incompetech.com) and Creative Commons music on [Openverse](https://openverse.org), preview, and save tracks for offline use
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

### Desktop app

To open Odeum in its own window from your application menu (needs Chrome, Chromium, Brave or Edge):

```bash
sh app/install.sh            # add Odeum to the menu
app/odeum                    # or start it directly
sh app/install.sh --remove   # take it out of the menu
```

The app window keeps its own storage, so export your shows from the browser and import them in the app.

## Shows and scenes

Each show (one per play) has its own cue list, split into scenes. Use the tabs under the toolbar to switch shows. Switching stops whatever is playing, so Odeum asks first if music is on.

- **+ New shows** and **+ Add scenes** accept several names at once, separated by commas.
- **+ Add cue here** on a scene sends new cues to that scene. You can also move a cue to another scene in its Settings.
- **Clear scene** removes a scene's cues; **Delete scene** removes the scene and its cues; **Clear all cues in this show** empties the show.
- **GO** runs through all scenes in order.
- **Export this show** or **Export all shows** saves a file. **Import** always adds new shows and never overwrites one. It also accepts cue lists exported by older versions.

## Music library

Type in the library search box to search two sources at once:

- **Kevin MacLeod** (incompetech.com, about 1,400 tracks): results are ranked, with title matches first. If no track matches every word, the closest matches are shown.
- **Openverse**: hundreds of thousands of Creative Commons tracks from Jamendo, Freesound, Wikimedia and others. Openverse returns up to 20 results per search without an account, and may pause briefly if you search very often.

Each result shows its licence. **Only music allowed for paid shows** (on by default) hides NonCommercial licences. **Add as cue** downloads the track into `sounds/` so it plays offline, and fills in its credit line.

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
- YouTube cues have no Intensity: the browser does not let a page change the sound of an embedded YouTube player. Use volume and Speed, or download the track as a file.
- Adding, removing or moving a cue stops playback, so prepare the cue list before the show.
- Do a full run-through on the machine and speakers you will use.

## Music rights

This repository contains no recordings. You are responsible for having permission to play the music you add. Kevin MacLeod's tracks are offered under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and require credit. Openverse tracks carry their own licences; check each one and use the generated credits.
