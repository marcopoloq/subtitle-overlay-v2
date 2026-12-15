import { getPageWindow } from '../core/pageWindow.js';
import { parseYoutubeJson3 } from '../subtitles/youtubeParser.js';
import { SubtitleSource } from './SubtitleSource.js';

const TOKEN_WAIT_MS = 5000;
const TOKEN_POLL_MS = 100;

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

/**
 * Id of the video in the page URL: /watch?v=<id>, /shorts/<id>, /live/<id>, /embed/<id>; '' when none.
 */
function videoIdFromLocation() {
	return new URLSearchParams(location.search).get('v') || (/^\/(?:shorts|live|embed)\/([\w-]+)/.exec(location.pathname) || [])[1] || '';
}

/**
 * YouTube: tracks come from the player response. YouTube only serves a timed text request that carries the player's token,
 * so a fetch makes the player load the track once, captures that request's URL and reuses it with the language swapped.
 */
export class YouTubeSource extends SubtitleSource {
	constructor() {
		super(parseYoutubeJson3);
		// Per video: the latest timed text URL the player requested with its token.
		this.tokenUrls = {};
	}

	/**
	 * Wraps the page's fetch and XMLHttpRequest to record the player's timed text requests.
	 */
	install() {
		const pageWindow = getPageWindow();
		const source = this;
		const originalFetch = pageWindow.fetch;

		pageWindow.fetch = function (...args) {
			source.recordTokenUrl(args[0]);

			return originalFetch.apply(this, args);
		};

		const originalOpen = pageWindow.XMLHttpRequest.prototype.open;

		pageWindow.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
			source.recordTokenUrl(url);

			return originalOpen.call(this, method, url, ...rest);
		};
	}

	recordTokenUrl(input) {
		try {
			const url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href);
			const videoId = url.searchParams.get('v');

			if (url.hostname.endsWith('youtube.com') && url.pathname === '/api/timedtext' && videoId && url.searchParams.has('pot')) this.tokenUrls[videoId] = url.href;
		} catch {
			// Request without a usable URL.
		}
	}

	/**
	 * Id of the page's video once its player response lists caption tracks; '' otherwise.
	 */
	getVideoId() {
		const videoId = videoIdFromLocation();

		if (videoId && !this.videoTracks[videoId]) {
			try {
				const response = getPageWindow().document.getElementById('movie_player').getPlayerResponse();
				const tracks = response.videoDetails.videoId === videoId ? response.captions.playerCaptionsTracklistRenderer.captionTracks : [];

				if (tracks.length) {
					this.videoTracks[videoId] = tracks.map(({ languageCode, kind }) => {
						const isAuto = kind === 'asr';

						return { lang: languageCode, label: `${languageNames.of(languageCode) || languageCode}${isAuto ? ' (auto)' : ''}`, isAuto };
					});
				}
			} catch {
				// The player is not ready yet; asked again on the next call.
			}
		}

		return this.videoTracks[videoId] ? videoId : '';
	}

	getEpisodeInfo() {
		return { videoId: videoIdFromLocation() };
	}

	async fetchText({ lang, isAuto }) {
		const videoId = videoIdFromLocation();
		const tokenUrl = this.tokenUrls[videoId] || await this.acquireTokenUrl(videoId, lang, isAuto);
		if (!tokenUrl) throw new Error('No caption token from the player');

		const url = new URL(tokenUrl);
		url.searchParams.set('lang', lang);
		url.searchParams.set('fmt', 'json3');
		url.searchParams.delete('tlang');
		url.searchParams.delete('name');
		isAuto ? url.searchParams.set('kind', 'asr') : url.searchParams.delete('kind');

		const response = await getPageWindow().fetch(url.href, { credentials: 'include' });
		const text = response.ok ? await response.text() : '';
		if (!text) throw new Error(`Empty subtitle response (HTTP ${response.status})`);

		return text;
	}

	/**
	 * Has the player load the track so its token-carrying request is captured, then restores the caption state; null when none arrives in time.
	 */
	async acquireTokenUrl(videoId, lang, isAuto) {
		const player = getPageWindow().document.getElementById('movie_player');
		if (!player) return null;

		const wasOn = Boolean(player.isSubtitlesOn?.());
		player.setOption('captions', 'track', { languageCode: lang, ...isAuto && { kind: 'asr' } });

		for (let waited = 0; waited < TOKEN_WAIT_MS && !this.tokenUrls[videoId]; waited += TOKEN_POLL_MS) {
			await new Promise((resolve) => setTimeout(resolve, TOKEN_POLL_MS));
		}

		if (!wasOn) player.toggleSubtitles?.();

		return this.tokenUrls[videoId] || null;
	}
}
