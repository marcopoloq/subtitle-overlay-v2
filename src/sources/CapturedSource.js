import { detectLanguage } from '../subtitles/language.js';
import { getPageWindow } from '../core/pageWindow.js';
import { gmRequest } from '../core/gm.js';
import { NO_TRACKS, SubtitleSource } from './SubtitleSource.js';

const SUBTITLE_EXTENSION = /\.(?:srt|vtt|webvtt|ass)(?:[?#]|$)/i;

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

/**
 * Language code from a `lang`-style query parameter or a language token in the file name; '' when unknown.
 */
function guessLanguage(url) {
	const fromQuery = url.searchParams.get('lang') || url.searchParams.get('language');
	const fromName = /(?:^|[_\-./])(zh-?(?:cn|tw|hans|hant)?|en|ja|ko|th|vi|id|ms|es|pt|ar)(?=[_\-./]|$)/i.exec(url.pathname);
	const code = (fromQuery || fromName && fromName[1] || '').toLowerCase();

	return /^zh-?(cn|hans)$/.test(code) ? 'zh' : code.replace(/^zh-?(tw|hant)$/, 'zh');
}

function trackLabel(lang, index) {
	try {
		return lang && languageNames.of(lang) || `Subtitle ${index + 1}`;
	} catch {
		return `Subtitle ${index + 1}`;
	}
}

/**
 * A streaming site whose player exposes no track list: the subtitle files (.srt/.vtt/.ass, or what `subtitlePattern` matches)
 * the player requests are captured from its fetch and XMLHttpRequest calls.
 * `hostPattern` limits capture to the site's subtitle hosts; `videoIdFromPath` reads the video id from the page path.
 * The file carries no language in the URL, so the language is read from the content and tracks show as "Subtitle N" until then.
 */
export class CapturedSource extends SubtitleSource {
	constructor({ parse, hostPattern, videoIdFromPath, subtitlePattern = SUBTITLE_EXTENSION }) {
		super(parse);
		this.hostPattern = hostPattern;
		this.videoIdFromPath = videoIdFromPath;
		this.subtitlePattern = subtitlePattern;
	}

	/**
	 * Wraps the page's fetch and XMLHttpRequest; must run before the player starts, hence @run-at document-start.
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

	recordSubtitleUrl(input) {
		try {
			const url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href);
			if (!this.hostPattern.test(url.hostname) || !this.subtitlePattern.test(url.href)) return;

			const videoId = this.videoIdFromPath(location.pathname) || this.latestVideoId || 'current';
			const known = this.videoTracks[videoId] || NO_TRACKS;
			if (known.some((track) => track.url === url.href)) return;

			const lang = guessLanguage(url);
			// A new list each time, so the track selects see the change.
			this.videoTracks[videoId] = [...known, { lang, label: trackLabel(lang, known.length), url: url.href }];
			this.latestVideoId = videoId;

			if (!lang) this.identifyLanguage(videoId, url.href);
		} catch {
			// Request without a usable URL.
		}
	}

	/**
	 * Names a track whose URL carries no language by reading its content.
	 */
	async identifyLanguage(videoId, url) {
		try {
			const text = await this.fetchText({ url });
			const lang = detectLanguage(text, this.parse(text));
			if (!lang) return;

			this.videoTracks[videoId] = this.videoTracks[videoId].map((track, index) => track.url === url ? { ...track, lang, label: trackLabel(lang, index) } : track);
		} catch {
			// Unreadable file: the track keeps its numbered label.
		}
	}

	/**
	 * Tries the page's fetch first and falls back to a cross-origin GM request when CORS blocks it.
	 */
	async fetchText(track) {
		try {
			const response = await getPageWindow().fetch(track.url, { mode: 'cors' });
			if (response.ok) return await response.text();
		} catch {
			// Blocked by CORS; retry below.
		}

		return gmRequest(track.url);
	}

	/**
	 * With an id in the page path only that video's tracks count; falling back to the latest video would offer the previous episode's subtitles after an SPA episode switch.
	 */
	getVideoId() {
		const pathId = this.videoIdFromPath(location.pathname);
		if (pathId) return this.videoTracks[pathId] ? pathId : '';

		return [this.latestVideoId, 'current'].find((id) => id && this.videoTracks[id]) || '';
	}
}
