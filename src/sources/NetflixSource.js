import { getPageWindow } from '../core/pageWindow.js';
import { parseSrt } from '../subtitles/srtParser.js';
import { SubtitleSource } from './SubtitleSource.js';

const WEBVTT_FORMAT = 'webvtt-lssdh-ios8';
const MANIFEST_PATTERN = /manifest|licensedManifest/;

/**
 * Netflix: the WebVTT text tracks in the playback manifest, read by hooking the page's JSON.
 */
export class NetflixSource extends SubtitleSource {
	constructor() {
		super(parseSrt);
		this.idOverrides = {};
	}

	/**
	 * Hooks the page's JSON.parse/JSON.stringify as the Netflix player uses them.
	 * Stringify: the manifest request must list the WebVTT profile and show all sub/dub tracks,
	 * otherwise Netflix omits the text tracks. Parse: reads the tracks from the manifest response.
	 */
	install() {
		const pageJson = getPageWindow().JSON;
		const originalParse = pageJson.parse;
		const originalStringify = pageJson.stringify;
		const source = this;

		pageJson.parse = function (...args) {
			const value = originalParse.apply(this, args);

			try {
				source.storeManifestTracks(value);
			} catch {
				// Never break Netflix's own parsing.
			}

			return value;
		};

		pageJson.stringify = function (...args) {
			const [data] = args;

			try {
				if (data && typeof data.url === 'string' && MANIFEST_PATTERN.test(data.url)) {
					source.requestTextTracks(data);
				}

				if (data && typeof data.movieId === 'number') {
					const videoId = data.params.sessionParams.uiplaycontext.video_id;
					if (typeof videoId === 'number' && videoId !== data.movieId) {
						source.idOverrides[videoId] = String(data.movieId);
					}
				}
			} catch {
				// Payload without the expected shape.
			}

			return originalStringify.apply(this, args);
		};
	}

	requestTextTracks(request) {
		for (const part of Object.values(request)) {
			if (!part || typeof part !== 'object') continue;

			if (Array.isArray(part.profiles) && !part.profiles.includes(WEBVTT_FORMAT)) {
				part.profiles.unshift(WEBVTT_FORMAT);
			}

			if (part.showAllSubDubTracks != null) {
				part.showAllSubDubTracks = true;
			}
		}
	}

	storeManifestTracks(value) {
		const result = value && value.result;
		const rawTracks = result && (result.timedtexttracks || result.textTracks);

		if (!Array.isArray(rawTracks) || !result.movieId) return;

		const tracks = [];

		for (const track of rawTracks) {
			if (track.isNoneTrack) continue;

			const downloadable = (track.ttDownloadables || track.downloadables || {})[WEBVTT_FORMAT];
			if (!downloadable) continue;

			const urls = downloadable.downloadUrls
				? Object.values(downloadable.downloadUrls)
				: (downloadable.urls || []).map(({ url }) => url);
			if (!urls.length) continue;

			const isClosedCaptions = track.rawTrackType === 'closedcaptions';

			tracks.push({
				label: (track.languageDescription || track.language) + (isClosedCaptions ? ' (CC)' : '') + (track.isForcedNarrative ? ' (forced)' : ''),
				url: urls[0],
				lang: track.language,
				isClosedCaptions,
				isForced: Boolean(track.isForcedNarrative),
			});
		}

		this.setTracks(String(result.movieId), tracks);
	}

	/**
	 * Registers a video's tracks and makes it the latest video.
	 */
	setTracks(videoId, tracks) {
		this.videoTracks[videoId] = tracks;
		this.latestVideoId = videoId;
	}

	/**
	 * Id of the title in the URL that has embedded tracks, falling back to the most recent manifest; '' when none.
	 */
	getVideoId() {
		const videoId = location.pathname.split('/').pop();
		const candidateIds = [videoId, this.idOverrides[videoId], this.falcorMovieId(videoId), this.latestVideoId];

		return candidateIds.find((id) => id && this.videoTracks[id]) || '';
	}

	/**
	 * The watch id in the URL, which stays the same whichever id the manifest uses.
	 */
	getEpisodeInfo() {
		return { videoId: location.pathname.split('/').pop() };
	}

	falcorMovieId(videoId) {
		try {
			return String(getPageWindow().netflix.falcorCache.videos[videoId].current.value[1]);
		} catch {
			return '';
		}
	}

	async fetchText(track) {
		const response = await getPageWindow().fetch(track.url, { mode: 'cors' });

		if (!response.ok) throw new Error(`HTTP ${response.status}`);

		return response.text();
	}
}
