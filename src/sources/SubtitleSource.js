// Shared so callers can compare track lists by reference.
export const NO_TRACKS = [];

/**
 * Base subtitle source: finds a site's tracks, fetches their text and parses it into cues {start, end, text} in ms.
 * Tracks are {label, url, lang}. Subclasses supply the site-specific parts.
 */
export class SubtitleSource {
	constructor(parse) {
		this.parse = parse;
		this.videoTracks = {};
		this.latestVideoId = '';
	}

	/**
	 * Installs the page hooks that discover tracks; runs before the player starts (@run-at document-start).
	 */
	install() {}

	/**
	 * Id of the current video that has tracks; '' when none.
	 */
	getVideoId() {
		return '';
	}

	/**
	 * Identity of the current episode for the subtitle library: {videoId}, '' when the page has no stable id.
	 */
	getEpisodeInfo() {
		const videoId = this.getVideoId();

		return { videoId: videoId === 'current' ? '' : videoId };
	}

	getTracks() {
		return this.videoTracks[this.getVideoId()] || NO_TRACKS;
	}

	async fetchText() {
		throw new Error('fetchText is not implemented');
	}

	/**
	 * Cues of a track: fetches its text and parses it with the site's format.
	 */
	async loadCues(track) {
		return this.parse(await this.fetchText(track));
	}
}
