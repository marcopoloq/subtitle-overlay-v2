import { getPageWindow } from '../core/pageWindow.js';
import { parseSrt } from '../subtitles/srtParser.js';
import { NO_TRACKS, SubtitleSource } from './SubtitleSource.js';

// e.g. https://api.viki.io/v4/videos/1104236v/auth_subtitles/en.vtt?app=...&stream_id=...&token=...
const SUBTITLE_URL = /api\.viki\.io\/v4\/videos\/([^/]+)\/(?:auth_)?subtitles\/([^/.?]+)\.(?:vtt|srt)/;
// e.g. https://manifest-viki.viki.io/v1/1274056v/akamai/main/mpd/.../manifest.mpd?app=...&token=...
const MANIFEST_URL = /manifest-viki\.viki\.io\/v1\/([^/]+)\//;
// The signed URL of any captured track also works for other languages, so these are offered without the player requesting them.
const DERIVED_LANGUAGES = ['en', 'ja'];

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

function languageLabel(lang) {
	try {
		return languageNames.of(lang) || lang;
	} catch {
		return lang;
	}
}

function withLanguage(url, lang) {
	return url.replace(/\/[^/.?]+(\.(?:vtt|srt))/, `/${lang}$1`);
}

/**
 * Viki: WebVTT files whose signed URLs are captured from the player's requests rather than built.
 */
export class VikiSource extends SubtitleSource {
	constructor() {
		super(parseSrt);
	}

	/**
	 * Wraps the page's fetch and XMLHttpRequest to record the subtitle files the Viki player requests.
	 */
	install() {
		const pageWindow = getPageWindow();
		const source = this;
		const originalFetch = pageWindow.fetch;

		pageWindow.fetch = function (...args) {
			source.recordSubtitleUrl(args[0]);

			return originalFetch.apply(this, args);
		};

		const originalOpen = pageWindow.XMLHttpRequest.prototype.open;

		pageWindow.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
			source.recordSubtitleUrl(url);

			return originalOpen.call(this, method, url, ...rest);
		};
	}

	/**
	 * Builds the subtitle tracks from the token in the manifest request, which the player sends on episode load even with no subtitle selected.
	 */
	recordManifestUrl(url) {
		const match = MANIFEST_URL.exec(url);
		if (!match) return;

		const videoId = match[1];
		const params = new URL(url).searchParams;
		const token = params.get('token');
		const app = params.get('app');
		if (!token || !app || this.videoTracks[videoId]) return;

		const baseUrl = `https://api.viki.io/v4/videos/${videoId}/auth_subtitles/en.vtt?app=${encodeURIComponent(app)}&token=${encodeURIComponent(token)}`;
		this.videoTracks[videoId] = this.deriveTracks(baseUrl, []);
		this.latestVideoId = videoId;
	}

	deriveTracks(url, requested) {
		return DERIVED_LANGUAGES.filter((derivedLang) => !requested.some((track) => track.lang === derivedLang)).map((derivedLang) => ({
			lang: derivedLang,
			label: languageLabel(derivedLang),
			url: withLanguage(url, derivedLang),
			isDerived: true,
		}));
	}

	recordSubtitleUrl(input) {
		try {
			const url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href).href;
			const match = SUBTITLE_URL.exec(url);
			if (!match) {
				this.recordManifestUrl(url);

				return;
			}

			const [, videoId, lang] = match;
			const known = this.videoTracks[videoId] || NO_TRACKS;
			if (known.some((track) => track.url === url)) return;

			const requested = [...known.filter((track) => !track.isDerived && track.lang !== lang), { lang, label: languageLabel(lang), url }];
			// A new list each time, so the track selects see the change.
			this.videoTracks[videoId] = [...requested, ...this.deriveTracks(url, requested)];
			this.latestVideoId = videoId;
		} catch {
			// Request without a usable URL.
		}
	}

	/**
	 * Id of the video in the URL that the player has requested tracks for, falling back to the most recent video; '' when none.
	 */
	getVideoId() {
		const urlVideoId = (/\/videos\/(\d+v)/.exec(location.pathname) || [])[1];

		return [urlVideoId, this.latestVideoId].find((id) => id && this.videoTracks[id]) || '';
	}

	async fetchText(track) {
		const response = await getPageWindow().fetch(track.url, { mode: 'cors' });

		if (!response.ok) throw new Error(`HTTP ${response.status}`);

		return response.text();
	}
}
