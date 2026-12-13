/**
 * Read-only view of the subtitles the downloader stored in IndexedDB; the store is injected for tests.
 */
export class SubtitleLibrary {
	constructor(store) {
		this.store = store;
	}

	/**
	 * Every stored language of one episode ({id, language, label, srt, ...}); [] when none or unreadable.
	 */
	async findForEpisode({ site, videoId }) {
		if (!videoId) return [];

		try {
			return await this.store.getAllFromIndex('byVideo', [site, videoId]);
		} catch {
			return [];
		}
	}
}
