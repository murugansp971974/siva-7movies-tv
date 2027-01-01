# QA report — 7Movies TV (Siva) v1.6.1

Tested against the live **7movies.mn** pages from headless Edge at **1366 × 768**, with the
module injected at page start (and into the VidRift player frame), plus an "old TV" pass
where the modern watch-page CSS is forced to fail and the module's fallback rules are
applied. Input was sent as real remote key events (keyCodes 37/38/39/40/13/10009/403/427/428).

> The headless browser shows its own Cloudflare "One more step" check a few seconds after
> each page load; it was removed between steps in the test harness. It does not appear on
> the TV. The same applies to the Cloudflare check inside the video iframe.

## Result

Everything that was tested works remotely after the v1.6.1 fixes below. No blocking bug was
found on the main paths (home → detail → watch, series → season/episode → watch, address bar,
pointer mode, player entry/jump box).

## What passed

| Area | Result |
|---|---|
| Home page | All sections collected (136 targets on the day); Down/Up move between rows; Up from the top row reaches the hero Play button and then the header (Home, Movies, TV, Discover, My List, API, Search, Discord, Settings, Ads); Left/Right move along rows; OK opens a poster; Back returns home and restores the ring. |
| Address bar | CH ▲ opens it with the current URL and focus; URL text navigates; plain text (`game of thrones`) goes to Google; Back and Esc close the bar; CH ▼ returns to 7movies home from any page. |
| Movie detail page | Go back, genre links, Play, Add to my list, Share, Download, collection banner, promo link, cast cards, trailers, related titles, comments all collected; arrows navigate; scrolling keeps the ring in view. |
| Add to my list | OK toggles it: icon becomes active and label changes to "Remove from my list". |
| Series page | Play → promo → episode 1; OK on an episode opens `/tv/…/watch?season=1&episode=1`; Back returns with the ring on the episode card. Season picker: OK opens the list, Up/Down move, OK commits (episode list changes and "Season N selected" toast appears), Back cancels without changing the season. |
| Watch page (modern) | Site layout untouched: player frame and iframe 1351 × 768. Down highlights the player; OK enters it and the **JUMP TO** box appears; Back leaves the player back to the page-level ring. |
| Watch page (old-TV simulation) | Fallback CSS fills the screen: frame 1351 × 768, iframe 1351 × 768, overlays over the full player, server switcher at the top centre. |
| Pointer mode | Red switches Selection ↔ Pointer; arrows move the cursor, OK clicks at the cursor, mode is remembered. |
| Dialogs | Download "Pick a quality", Download "No files yet" and Trailer modals: ring enters the dialog, arrows stay inside, Back closes it and restores the ring to the opener (see below). |

## Fixed in v1.6.1 (found by this QA pass)

### 1. [Medium, fixed] Watch page: top overlay controls could not be reached with the arrows
The full-screen player iframe starts at `0,0`, so the site's **Direct Polaris / Embeds**
buttons at the top were not "above" it for the arrow logic. Only the iframe was reachable.

**Fix:** `fillsViewport()` plus special steps in `moveFocus()` for a full-viewport frame on
the top page: **Up** from the frame moves to the controls in its top strip; **Down** from
such an overlay control returns to the frame.

**Re-test:** `Down` → `IFRAME[0,0,1351,768]`; `Up` → `SUMMARY[Direct Polaris]`;
`Right` → `SUMMARY[Embeds]`; `Up` stays; `Down` → `IFRAME`; `Up` → nearest overlay
(`Direct Polaris` when starting from the frame's centre); OK on the frame enters the player
(jump box shown).

### 2. [Medium, fixed] Series page: episode Download button could not be reached
The download icon is a 34 × 34 button inside the episode row (`ARTICLE`), so **Right** on
the row found nothing.

**Fix:** in `moveFocus()` (top page), when Left/Right finds no candidate outside the current
item, step into a visible child control on that side; from a child, the opposite arrow steps
back out to the containing item.

**Re-test:** episode 1 → `Right` → `BUTTON[Download episode 1]`; `Right` again stays;
`Left` → back to `ARTICLE`; `Down` → episode 2; `Up` → episode 1. OK on the download button
opens the "Pick a quality" dialog.

### 3. [Low–Medium, fixed] Site dialogs were not navigable and Back left the page
Download and Trailer dialogs opened, but the ring stayed on the page button, arrows went to
elements behind the dimmed backdrop, and Back called `history.back()`.

**Fix:** on the top page a visible modal (`[role="dialog"]`, `[role="alertdialog"]`,
`[aria-modal="true"]`, `dialog[open]`) is now a navigation scope (`scopeOf()`/`modalOf()`).
`activate()` checks for a newly opened dialog and moves the ring into it; arrows stay
inside; **Back** presses the dialog's close control (Escape fallback) and, once it closes,
puts the ring back on the button that opened it. The player-frame popup logic is unchanged
except that it now shares the same `activate()` code path.

**Re-test:**
- Movie Download ("No files yet"): ring enters `Close downloads`; Down → `Open Streamrip`;
  Up → `Close downloads`; Back closes the dialog, URL unchanged, ring back on `Download`.
- Trailer: ring enters `Close trailer`; Down → YouTube `IFRAME`; Up → `Close trailer`;
  Back closes the trailer, URL unchanged, ring back on `Final Trailer`.
- Series episode Download: ring enters `Close downloads`; Down walks the quality rows
  (`4K BluRay`, `4K BluRay REMUX`, …); Up walks back to `Close downloads`; Back closes and
  the ring returns to `Download episode 1`.

## Remaining observations (not fixed)

- **[Low] Comment "Report" / "Reply" buttons can be a Down dead-end.** In the comments
  section, Down from "Sign in to leave a comment" reaches the floating `Report` button at
  the bottom of the screen; pressing Down again does nothing because the following content
  starts above its bottom edge. Up escapes. (Workaround: Up, or Pointer mode.)
- **[Low] After Back from a watch page the first Down may land on the site promo banner.**
  Returning to the movie page restores a scroll position where Play is just below the fold
  (y = 808); with nothing highlighted, the first Down picks "Always find 7Movies"
  (y = 656). Pressing Up or starting from Play works normally.
- **[Low] Share button appears to do nothing in the test browser.** OK on Share showed no
  dialog, no toast and no URL change. This is probably the site relying on `navigator.share`
  / a pop-up that the TV browser does not provide; needs a check on the real TV. Pointer mode
  and Back are unaffected.
- **[Info] The sister-site promo link is not blocked.** "Always find 7Movies" leads to
  `https://7movies.fyi/`. It is a normal link (not an ad overlay), so the ad blocker leaves
  it alone. Add its host to the block list if it should be blocked too.
- **[Info] Ad-block counter stayed at 0 during the tests.** No third-party ad overlay was
  served to the headless browser, so overlay/ad blocking itself was not exercised this time.
  The existing ad URL list and click-jacking removal code were not changed.

## Harness notes (not module bugs)

- The test harness can broadcast each key to the top page *and* every iframe. While the ring
  is on the watch-page iframe, that would also send the key into the player and let the
  player grab focus. The watch-page overlay tests therefore send keys only to the top page,
  which matches the TV (focus stays on the page until OK enters the player).
- The old-TV watch test forces the TV's missing CSS features to fail and applies the
  module's fallback rules with the `@supports` wrapper removed (modern Edge supports
  `aspect-ratio`, so the real gate would otherwise hide them). On the real Tizen 5.5 TV the
  `@supports` gate evaluates true and the fallback applies by itself.
