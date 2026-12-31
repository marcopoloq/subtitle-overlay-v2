# Subtitle Overlay v2

A [Tampermonkey](https://www.tampermonkey.net/) userscript that shows a custom subtitle overlay on video players. It supports Netflix, Viki, Youku, iQiyi and YouTube, with Japanese dictionary lookup.

> This project was written with AI assistance. It was inspired by the Language Reactor plugin and a [Greasy Fork script](https://greasyfork.org/scripts/26654).

## Features

- Two identical subtitle slots, so you can show two languages at once.
  - Each accepts a custom `.srt` file and has its own language, font size and timing offset.
- Works on Netflix, Viki, Youku, iQiyi and YouTube.
- Japanese support per slot (switchable between None and JP; top defaults to JP, bottom to None).
  - Subtitles are tokenized with [kuromoji](https://github.com/patdx/kuromoji.js), loaded in memory.
  - Hover over a word to look it up with the [Jisho](https://jisho.org/) API. Click to pin the entry.
  - Words are colour-coded by JLPT level.
- Picks the same subtitle track as on the previous episode.
- Shows subtitles stored by `subtitle-downloader-local.js` as `Library: <language>` tracks (read-only; the overlay never downloads or stores).
- Adjustable font size, vertical position and timing offset. Each slot's font size and language choice are remembered. An optional per-slot "Keep timing" toggle keeps the timing offset across episode switches (and reloads).

## Install

1. Install Tampermonkey.
2. Build the script (see below), then copy `dist/subtitle-overlay-v2.user.js` into a new Tampermonkey script.

## Hotkeys

`a`/`d`/`w`/`s` are active when a top track is loaded.

| Key | Action                    |
| --- | ------------------------- |
| `a` | Previous cue              |
| `d` | Next cue                  |
| `w` | Restart current cue       |
| `s` | Pause / resume            |
| `x` | Hide / show bottom track  |
| `Shift+a` | Previous bottom cue |
| `Shift+d` | Next bottom cue     |
| `Shift+w` | Restart current bottom cue |

`x` and `Shift+a/d/w` work whenever the bottom track has cues, with or without a top track. There is no `Shift+s`.

## Development

```sh
npm install
npm run build      # minified userscript in dist/
npm run build:dev  # unminified, easier to read
npm run dev        # dev harness with a fake video
npm test
```

## Privacy and network access

The script only displays subtitles that the site already serves to you. It doesn't download or redistribute video. It makes these requests:

- the site's own subtitle files (`@connect` entries for iQiyi, Youku and so on)
- `jisho.org` for dictionary lookups
- `cdn.jsdelivr.net` for the kuromoji dictionary, cached in IndexedDB
- No request for the subtitle library: it reads the `tm-subtitle-library` IndexedDB database that the local downloader fills, and never creates it.

Settings are stored in `localStorage`, per site. Nothing is sent to any server of mine.

## Disclaimer

This project isn't affiliated with Netflix, Viki, Youku, iQiyi or Jisho. Use it according to each site's terms of service.

## Credits

- [kuromoji.js](https://github.com/patdx/kuromoji.js) for tokenizing
- [Jisho](https://jisho.org/) for dictionary data
- JLPT word lists from a public labeling list

See [DESIGN.md](DESIGN.md) for the design decisions behind each part.

## License

[MIT](LICENSE)
