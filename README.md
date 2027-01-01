# 7Movies TV (Siva) — TizenBrew module

A small TizenBrew module that opens **https://7movies.mn/** full-screen on a Samsung TV, with a TV-style arrow-key selection, an on-screen address bar and an ad/pop-up blocker.
This copy is tuned for the 2020 Samsung **UA32T4700** (Tizen 5.5) and fixes the remote-control selection problems seen there while leaving Senthil's original module untouched.

## Install

1. Create a **public** GitHub repository named `siva-7movies-tv`.
2. Upload `package.json`, `userScript.js` and this `README.md` to the repository **root** (branch `main`).
3. On the TV open **TizenBrew → Add GitHub Modules**, enter:

   ```
   murugansp971974/siva-7movies-tv
   ```

   Close the keyboard with **Done**, press **Back** once more, wait ~30 seconds, then go back to the home screen — the **7Movies TV (Siva)** tile appears.
4. Open the tile. 7movies.mn loads inside the app.

## What was fixed (v1.6.1)

Found during a full remote-control test against the live site (details in `QA-REPORT.md`):

- **Server switcher reachable on the watch page.** The full-screen player covered the whole page, so from the player area **Up** found nothing and the site's **Direct Polaris / Embeds** buttons at the top could only be clicked in Pointer mode. Now, when the red ring is on the full-screen player, **Up** moves to the top overlay buttons (Left/Right switches between them) and **Down** returns to the player. **OK** on the player still steps inside it.
- **Episode Download button reachable.** On a series page the "Download episode" icon sits at the right edge *inside* each episode row, so **Right** on the highlighted episode did nothing. **Right** now steps onto the Download button, **Left** returns to the episode row, and **OK** opens its quality dialog.
- **Site dialogs work with the remote.** Opening **Download** ("Pick a quality") or a **Trailer** now moves the red ring straight into the dialog; arrows stay inside it and **OK** presses its buttons. **Back** closes the dialog and returns the ring to the button that opened it, instead of leaving the page. (Share still depends on the site/browser share support.)

## What was fixed (v1.6.0)

- **Movie player fills the screen straight after Play.** The watch page (`/movie/<id>/watch`) sized its player with CSS the TV's older browser does not understand (`height: 100dvh`, `aspect-ratio`, `inset`), so the video box collapsed to a thin ~100 px strip and you had to press Down, Down, OK on the player's Fullscreen button every time. The module now supplies equivalent fallback rules (wrapped in `@supports not (aspect-ratio: 1 / 1)`, so modern browsers keep the site's own layout): the player opens at full screen height immediately, the video frame fills it, and the page's own overlays (Direct Polaris / Embeds switcher) keep their positions. Also covers 16:9 players elsewhere on the site and the page's "player fills screen" mode.
- **Season picker works on series pages.** The "Season 1" control on a TV series page is a native `<select>`, and pressing OK on the remote could never open its drop-down (the browser only opens it for a real tap), so nothing happened. Pressing OK on it now opens a TV-style list (Season 1, Season 2, …): Up/Down moves the red highlight, OK selects the season (the episode list updates and a short "Season 3 selected" message appears), and Back closes the list without changing anything. The highlight returns to the Season button afterwards. The same picker is used for any other native drop-down on the site (e.g. "Comments about") and in Pointer mode.

## What was fixed (v1.5.0)

- **Red ring no longer disappears.** The highlight is tracked by the script itself (not by browser `:focus` alone), is drawn inside the button so panels cannot clip it, and is put back if the player re-renders its control bar or rewrites the button's classes.
- **No more random jumps.** Buttons hidden behind an open Settings/Server/Subtitles panel, covered by a popup, or parked outside the screen are no longer pickable. Arrow moves only consider what is actually visible and clickable, preferring the control lined up with the current one.
- **All player buttons are reachable.** The left-side controls (Play/Pause, 10 s back/forward, Mute), the timeline, the right-side buttons and the fullscreen button can all be reached from each other — on both the labelled bar and the compact (touch-style) bar.
- **Popups take over the arrows.** Pressing OK on a button that opens a menu or panel moves the red ring straight into the popup (onto its active row, else its first row). While it is open, arrows only move inside it, so the ring cannot slip out to buttons behind it. Closing the popup returns the ring to the control that opened it.
- **Menus that redraw themselves are followed.** When the player rebuilds its Quality / Audio / Subtitles menu (track lists load asynchronously) or switches to a sub-page such as Quality options, the ring follows to the matching / active row or to the sub-page's Back button.
- **Settings popup fully navigable.** Every row and column (Quality, Server, Subtitles, Audio, speed/fit buttons and the bottom rows) can be reached, including rows that need the panel to scroll; toggles built as a hidden checkbox inside a label work with OK.
- **Plain-div buttons respond to OK.** Player rows that are `div`/`li`/`span` (no real `<button>`) are detected by their pointer cursor and receive a full click (pointer + mouse + click).
- **Timeline recognised on more players** (e.g. `seek-track` bars), and if the video length is not loaded yet Left/Right simply move the highlight instead of doing nothing.
- **Down from the timeline** lands on the first control of the row below (Play), and **Down with nothing selected** lands on the bottom control row instead of the top-left back arrow.
- **Other players covered.** Tested against the player used on 7movies' main embed hosts (VidRift and VidY), including VidY's seek bar and its Quality / Audio & Subtitles popovers.

## Remote controls

**Selection mode (default)** — like a normal TV app, no cursor:

| Button | Action |
|---|---|
| Arrow keys | Move the red highlight from one link / button / poster to the next |
| OK | Open the highlighted item (or type in a text box) |
| Back | Previous page |
| Up/Down while typing | Leave the text box and go back to the highlight |
| CH ▲ | Open the address bar (type any website or search text) |
| CH ▼ | Go to 7movies.mn home |
| Play / Pause | Play or pause the video on screen |
| Rewind / Fast-Forward (if on the remote) | Jump back / forward 10 seconds |
| Green | Open the **Jump box** on the player (choose an exact time) |
| Red | Switch to Pointer mode / back to Selection mode |

On a **series page**, highlight **Season 1** (it sits just above the episode list), press **OK**, pick the season with ▲/▼ and press **OK** again. The episode list switches to that season. **Back** closes the list without changing the season. With an episode highlighted, **Right** steps onto its **Download** button and **Left** goes back to the episode row.

On the **watch page**, the red ring first lands on the player area: **OK** steps into the player, while **Up** moves to the site's **Direct Polaris / Embeds** server buttons at the top (◄/► between them, **Down** returns to the player). Dialogs such as **Download → Pick a quality** or a **Trailer** are navigated with the arrows, and **Back** closes them and puts the ring back on the button that opened them.

**Video player** — the player runs inside its own frame:

1. Highlight the video area (red border around the player) and press **OK** to step into the player.
2. The **JUMP TO box** opens at the top of the screen straight away (while the video is still loading, wait a moment and press **OK** on the player area again, or press the **Green** button at any time).
3. **Jump to any exact point (middle, a scene, etc.):**
   - **◄ / ►** moves the target by 2% of the movie per press (hold the key to move faster). **Rewind / Fast-Forward** (if on the remote) move it by ±10 seconds per press.
   - The red bar in the box and the time `1:02:10 / 2:04:00` show exactly where you are aiming. The player's own preview thumbnail also follows along when the control bar is visible.
   - Press **OK** to jump there. **Back** closes the box without jumping.
4. **Down** closes the box and moves the highlight onto the player's buttons — Play/Pause, Rewind/Forward, **Server** (switch source/provider), **Settings** (quality, speed), **Subtitles**, Fullscreen, Mute. Arrows move between buttons; **OK** presses the highlighted button. Panels that open (Server, Settings, Subtitles) are navigated the same way. The player's timeline can also be highlighted and aimed at with ◄ / ►, which opens the same Jump box.
5. Press **Back** to leave the player and return to the page (press Back again to go to the previous page). Back also exits fullscreen first.
6. With the highlight on the player (not inside it) or inside it with nothing highlighted, **Rewind / Fast-Forward** keys still jump ±10 seconds and show the time on screen.

**Pointer mode** — a free on-screen cursor for hard-to-reach spots:

| Button | Action |
|---|---|
| Arrow keys | Move the white/red cursor (hold near the top/bottom edge to scroll) |
| OK | Click where the cursor is |
| Red | Switch back to Selection mode |

## Notes

- 7movies.mn is a third-party streaming site, not affiliated with this module. What you watch there is your own responsibility under your local rules.
- The module is not a frame, so the site's "no embedding" header does not block it. If the site later changes its players or blocks TV webviews, the module may stop working.
- Ad/pop-up blocking is best-effort host blocking; some sites find new ad domains over time.
