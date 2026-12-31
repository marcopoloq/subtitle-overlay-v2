# Design notes

Historical design decisions for each part of the script.

## 0.1: Set up file structure.

1. A function that takes an SRT file to display. This is the same for all players.
2. A collection of all hotkeys. This is the same for all players.
3. The player, a parent class each site inherits from. It must support the controls from (2).
   - 3b. Each player: currently Netflix, Viki, Youku and iQiyi.
4. Fetching subtitles, which differs per player. The result is a normalized subtitle that (1) can use.
   - 4b. Each site uses a completely different way of fetching subtitles, and a different subtitle format.
   - 4c. Add parsers for each subtitle format that turns them into a `{start, end, text}` format.

### 0.1 decisions

- **Player and fetching:** separate per site.
  - A `Player` subclass covers seek, play, pause, the video element and the caption mount point.
  - A `SubtitleSource` covers track discovery, fetching and parsing.
  - A hostname registry pairs them.
- **Normalized subtitle:** parsed cues `{start, end, text}` in ms.
  - Each source parses its own format (VTT/TTML, Viki, ASS, iQiyi XML).
  - An SRT parser turns local `.srt` files into the same shape.
  - Function (1) takes cues.
- **Hotkeys:** four keys.

  | Key | Action              |
  | --- | ------------------- |
  | `a` | Previous cue        |
  | `d` | Next cue            |
  | `w` | Restart current cue |
  | `s` | Pause / resume      |

  They are a declarative key-to-action map run against the `Player` API, and are only active when a top track is loaded. No remapping.
- **Build:** Vite, one bundled userscript, `header.txt`, dev harness with fake video, with `build:subtitle-overlay-v2` and `dev:subtitle-overlay-v2` npm scripts.
- **UI scope:** cue rendering (top and bottom slots), file and track picker, vertical position, font size. The Japanese tokenizing, popup, JLPT colours and timing offset are left for 0.2.
- **Tests:** unit tests for the SRT parser, each source's format parser (with fixtures), active-cue lookup and the hotkey map against a fake `Player`. Site hooks (Netflix manifest, Youku/iQiyi capture) are checked manually in the dev harness.
- **Captured-site helper:** the shared helper (Youku/iQiyi) is ported as-is (see 4c).

---

## 0.2: Japanese dictionary and learning

1. The dictionary labels words by colour.
2. Lookup by mouseover.

More languages will be added later, so everything language-specific sits behind one seam.

### 0.2 decisions

- **Scope:** Tokenizing, label colours, hover lookup, click-to-pin with full entries, ruby and the manual timing offset. The One Piece second-half toggle is dropped.
- **Language module:** a `Language` base class with a `JapaneseLanguage` subclass and a registry keyed by language code (`{ ja: JapaneseLanguage }`), the same pattern as `Player` / `SubtitleSource`. A module bundles `load()`, `tokenize(text)`, its label list and `lookup(key)`.
- **Active language:** one at a time, a hard-coded `ACTIVE_LANGUAGE = 'ja'`. Core only asks the registry for it. The dropdown and persistence come with the second language. It is not the same as a track's detected language (`detectLanguage()`), which plays no part here.
- **Interactive text:** top slot only, with no language check. If the top track is not in the active language the segments are the user's problem.
- **Labels:** the module declares an ordered `[{key, name, color}]` list (JLPT N5..N1 plus `unlisted` for Japanese).
  - Segments are `{text, interactive, lookup, label, reading}` with `label: key | null`.
  - Core builds the CSS from the list (there is no legend in the panel) and never mentions JLPT.
- **Lookup:** `lookup(key)` returns the normalized `[{word, reading, meanings: [{partOfSpeech, glosses[]}]}]`.
  - Core owns the compact and pinned popup rendering, the pause-on-open behaviour and the cache (memory + IndexedDB, keyed by language + lookup key).
  - The module owns fetching, rate limit and prefetch budget (Jisho for Japanese).
- **Loading:** cues render as plain text first. `load()` runs in the background and the current and later cues re-render with segments when it resolves.
  - A failed load leaves plain text, shows an error line in the panel and retries on a later cue.
  - Playback and hotkeys never depend on the module.
- **Data:** the kuromoji dictionary is fetched at runtime from the pinned jsDelivr URL and cached in IndexedDB, as in v1. The JLPT word lists are likewise fetched from jsDelivr (`jlptWords.json`) and cached in IndexedDB, not bundled. A module's `load()` may fetch and cache its own data.
- **Timing offset:** manual, in ms, for the top slot only (local file or site track).
  - The bottom slot is never shifted.
  - It resets to 0 when the top track is cleared, including on an episode switch.
  - Hotkey seek targets include it.
- **Tests:** unit tests with the dictionary and network faked: segment/label building, JLPT index, ruby, the Jisho-to-normalized mapper, lookup cache and rate budget, offset in cue lookup, and the renderer and popup against a fake `Language`. The real dictionary load and live Jisho calls are checked manually in the dev harness.

---

## 0.3: Auto track

Automatically select the same subtitle as on the previous episode.

### 0.3 decisions

- **Scope:** carry-over only.
- **Remembered choice:** when a site track is picked in a slot, its `label` is saved for that slot. A video's tracks are matched by exact label (not `url`, which differs per episode, and not `lang`, which may be detected late).
- **Persistence:** `localStorage`, one key per slot, per origin, so each site keeps its own. It survives reloads, so the first video after a reload is also auto-selected.
- **Local file:** a local `.srt` file is never saved. Loading one leaves the slot's saved track as it was.
- **Clear:** pressing Clear on a slot forgets that slot's saved label. The automatic clear on an episode switch does not.
- **Applying:** once per video per slot, as soon as a track with the saved label appears. A manual pick or Clear on that slot stops it for that video. The slots are independent.

---

## 0.3.1

- Add a dropdown to select the language support for the top track. Current options are None and JP.
- Save subtitle size to local storage so it persists through reloads.
- Add a hotkey to hide and show the bottom track. The top track is always shown.

### 0.3.1 decisions

- **Supersedes** the 0.2 note that the dropdown and persistence wait for the second language. The hard-coded `ACTIVE_LANGUAGE` goes away.
- **Language dropdown:** in the Top track section, options None and JP. It sets the active language for the top slot only. It is not a track's detected language.
- **None:** cues render as plain text, with no tokenizing, hover or click. The kuromoji dictionary is not fetched until JP is first selected, and the panel error line stays empty.
- **Representation:** a null-object `NoLanguage` registered as `none` next to `ja` (`{ none: NoLanguage, ja: JapaneseLanguage }`), with empty `labels`, identity `tokenize` and empty `lookup`.
  - Core never branches on "no language".
  - One module instance per code is kept, so switching back to JP does not reload it.
  - The session and lookup cache follow the active module.
  - The label CSS is built from the union of all registered languages' labels, so JP colours exist after a switch from None.
- **Persistence:** the choice is saved in `localStorage`, one key, per origin. The default on first run is JP.
- **Switching:** the current cue re-renders at once. A pinned popup is closed (resuming playback as a normal close does) when you switch.
- **Font size:** both slots save their size in `localStorage`, one key per slot, per origin, and restore it on load (clamped to 1–4 vw as today).
- **Hide bottom track:** the `x` key toggles it.
  - It is a view flag only, so the cues, cursor and auto track keep running while hidden.
  - The flag is session-only: it survives Clear, episode switches and auto track, and resets on reload.
- **`x` gate:** works whenever the bottom slot has cues, with or without a top track. `a`/`d`/`w`/`s` keep the top-track gate, so the handler gets a per-action gate. When `x` does nothing, the key is not captured and the site keeps it.
- **UI:** no panel indicator or button for the hidden state. The hotkey is the only control.
- **Tests:** unit tests for the language registry entry and `NoLanguage`, font size and language persistence (including unavailable storage), the `x` action and its gate against a fake `Player`, and the dropdown switch (popup closed, cue re-rendered, no dictionary load on None).

## 0.3.2

- Move the JLPT words to an import.
- Make the top and bottom slots identical: one shared code path, same features.
  - Add a file picker for the bottom slot.
  - Add a mantual timing adjustment for the bottom slot.
- Give bottom track a fixed size of 2 lines to prevent text jumping.

### 0.3.2 decisions

**Identical slots**

- **Same features:** the bottom slot gets everything the top slot has: language select and error line, timing offset with "Reset timing", font size, Clear, and the hover/click popup. This supersedes the 0.3.1 note that the language dropdown is top only, and the top-only interactivity.
- **Only difference:** the bottom slot alone has a hide key (`x`, `isBottomHidden`, `tm-srt-concealed`). The top slot gets no hide key.
- **Hotkeys:** `a`/`d`/`w`/`s` stay on the top track, with the offset from `state.top.offsetMs`; Bottom seek keys are Shift+asdw (see 0.3.4 decisions), which changes `hotkeys.js`.
- **Vertical position:** stays global (`state.bottomPercent`, one field in the panel header, one caption container).
- **Language:** per slot, with a per-slot storage key. Top defaults to JP, bottom defaults to None. Modules stay shared per code, so the dictionary loads once.
- **Popup:** one shared `Popup`, with the cache chosen per open (the slot that owns the hovered word). A language switch on a slot closes the popup only if that slot owns the open word.
- **Offset:** per slot, not persisted.
- **State:** `state.top` / `state.bottom` gain `name`, `offsetMs` and `activeLanguage`; the global `state.offsetMs` goes away. Functions take the `slot`, not extra parameters.

**Changes**

- `languages/registry.js`: `readLanguageCode(slotName)` / `saveLanguageCode(slotName, code)`, per-slot key and default.
- `languages/ActiveLanguage.js`: takes the slot name and saves under its key.
- `state.js`: `makeSlot(name)` adds `name`, `offsetMs`, `activeLanguage`.
- `captions.js`: `createCaptions` builds both lines in one loop with the same hover/click wiring. `updateSlotCaption(slot, ...)` drops the `interactive` parameter; `updateCaptions` calls it for each slot. Only the bottom concealed toggle stays special.
- `popup/Popup.js`: the cache is passed per open, and the popup remembers which slot owns the open word.
- `panel.js`: `createTopSection` and `createBottomSection` become one `createSlotSection(slot, ...)`, with one idle-status constant. `createPanel` loops over the slots.
- `overlay.js`: one `activeLanguage` per slot, created in a loop. Session-change and switch wiring is written once and resets the cursor of the slot that changed.
- `app.js`: hotkeys read `state.top.offsetMs`; the header comment is updated.
- Rebuild `dist/subtitle-overlay-v2.user.js`.

**Tests**

- Update `panel.spec.js`, `captions.spec.js`, `languageSwitch.spec.js`, `popup.spec.js`, `fontSizePersistence.spec.js` and `autoTrack.spec.js` for the new shapes. `hotkeys.spec.js` stays unchanged.
- Add: bottom language select and per-slot persistence; bottom offset and reset; bottom hover/click opens the popup with the bottom cache; a switch on one slot leaves the other slot's popup open.

## 0.3.3: Subtitle library (read-only)

- The overlay only reads. `subtitle-downloader-local.js` owns the `tm-subtitle-library` database (v1, store `subtitles`, in-line key `id`, index `byVideo` on `['site', 'videoId']`, raw SRT in `srt`).
- `core/db.js` opens it read-only and aborts the upgrade, so no empty database is created before the downloader has run. A missing database reads as no entries.
- `withLibrary(source, library, siteName)` wraps all four sources in `createSite`: library tracks `Library: <label>` are appended to the site tracks, `loadCues` parses the stored SRT with `parseSrt`, and `getVideoId()` falls back to the episode id while entries exist.
- Lookup is by `site` + watch id only (`getEpisodeInfo().videoId`; Netflix: URL id, base: `getVideoId()` with `'current'` turned into `''`). Season, episode and title are display data and never used.
- The entries of the current episode are cached and re-read on episode change only; a download made while the episode is open shows after the next episode change.

## 0.3.4

- YouTube support.
- Add modifier keybinds to navigate bottom track cues (Shift+adw).

### 0.3.4 decisions

**Bottom track hotkeys**

- **Keys:** Shift+`a` previous cue, Shift+`d` next cue, Shift+`w` restart current cue. There is no Shift+`s`; `s` stays the single pause / resume key.
- **Modifier:** Shift, not Ctrl. Ctrl+W closes the tab on Windows and Linux and cannot be intercepted, and Ctrl+S/D/A are browser shortcuts.
- **Maps:** the top map now rejects Shift. Before, Shift+A fired the top action, because the handler lowercased `event.key` and only rejected ctrl, meta and alt. A separate Shift-only bottom map is added. This supersedes the 0.3.2 note that `hotkeys.js` does not change.
- **Matching:** `event.key.toLowerCase()` with `event.shiftKey` choosing the map. Not `event.code`, so non-QWERTY layouts keep working, and Caps Lock does not change which map fires.
- **Gate:** active whenever the bottom slot has cues, the same as `x`. No top track needed, and the concealed state does not matter. When it does nothing, the key is not captured and the site keeps it.
- **Offset:** bottom seeks use `state.bottom.offsetMs`; top seeks keep `state.top.offsetMs`. Offsets stay per slot.
- **Tests:** in `hotkeys.spec.js` against a fake `Player`: Shift+A/D/W seek bottom cues with the bottom offset; plain A/D/W/S no longer fire with Shift held; the bottom gate works with no top track and falls through when the bottom is empty. Netflix and YouTube are checked manually in the dev harness for sites claiming Shift+A/D/W.


## 0.3.5

- Add a per-slot "Keep timing" toggle: the manual timing adjustment survives an episode switch, even with no track loaded.
- Hide the minimized panel's toggle button in fullscreen.

### 0.3.5 decisions

**Keep timing**

- **Scope:** one toggle per slot, next to that slot's offset field.
- **Episode switch:** the automatic clear skips the offset reset, so the offset stays with no track loaded. The Clear button and "Reset timing" still zero it.
- **Persistence:** the toggle is saved per slot in `localStorage`, like the font size. While on, the offset is saved and restored too (supersedes "not persisted" from 0.3.2). While off, it is session-only.
- **Unticking:** keeps the current offset, stops saving it and deletes the saved value, so a reload starts at 0.
- **No show detection:** a kept offset carries over to a different show until you untick or reset.

**Hide toggle in fullscreen**

- **Scope:** only the minimized panel's toggle button (`tm-srt-toggle`) is hidden. Captions, hotkeys and an already open panel are untouched.
- **Mechanism:** one CSS rule in `styles.js`, `:fullscreen #OVERLAY_ID .tm-srt-toggle { display: none }`. It matches because `placeOverlay()` moves the overlay into the fullscreen element. No JS, no state.
- **Consequence:** nothing but the toggle reopens a minimized panel, so its settings are out of reach until fullscreen exits. Accepted.
- **Tests:** a spec asserts the injected stylesheet contains the `:fullscreen` rule (jsdom cannot match `:fullscreen`). Fullscreen itself is checked manually on Netflix and YouTube.
- **Reference:** the Netflix downloader menu also vanishes in fullscreen, but only because it sits in `body` and is never moved into the fullscreen element. The overlay hides on purpose instead.

---

## 1.0: Cue list

- A view listing every line of a loaded subtitle. Each line is a button that seeks the video to that line.

### 1.0 decisions

- **Placement:** a new collapsible "Cue list" `<details>` in the panel, built by `createCueListSection` in a new `src/cueList.js`. It is not a separate drawer, so it shares the panel's fullscreen limit (0.3.5): once the panel is minimized in fullscreen it cannot be reopened until fullscreen exits.
- **Slot:** one list with a Top/Bottom switch, defaulting to Top. The choice is session-only. Both slots share the one code path (0.3.2).
- **Rows:** one `<button>` per cue, showing only the text, with no timestamp. The whole row is the button, so keyboard focus works for free.
- **Text:** plain text first, then JLPT-coloured segments from the slot's active language, with no ruby and no hover, click or popup. Tokenizing is lazy: an `IntersectionObserver` tokenizes a row when it scrolls into view, sharing the `getSegments` cache with the captions. A row re-renders when the slot's language module becomes ready or the language is switched.
- **Seek:** a row seeks to `cue.start + slot.offsetMs + 30` ms (the hotkey nudge) via `player.seek`. It leaves the paused or playing state alone.
- **Active row:** highlighted from `slot.lastCueIndex`, checked on the playback tick. The list auto-scrolls to it, pauses when you scroll by hand, and resumes after 4 s without scrolling.
- **Rebuild:** the list rebuilds when the slot's cues change (new track, local file, Clear, episode-switch clear leaves it empty). While the section is collapsed or the panel is hidden, nothing is rendered or updated.
- **Out of scope:** search, filtering, per-cue copy, and showing both slots at once.
- **Tests:** a new `cueList.spec.js` covering row building, the seek target with offset, the active highlight, the slot switch, the empty state, rebuild on cue change and lazy tokenization against a fake `Language`; `panel.spec.js` updated for the new section. The dev harness is checked manually.
- **Build:** rebuild `dist/subtitle-overlay-v2.user.js`.
- **Versioning:** from here on the script is `1.0.0` (`package.json`, `package-lock.json`, `header.txt`). The earlier parts are renamed 0.1 to 0.3 and their patches 0.3.1 to 0.3.5.
