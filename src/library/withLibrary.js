import { NO_TRACKS } from '../sources/SubtitleSource.js';
import { parseSrt } from '../subtitles/srtParser.js';

/**
 * Wraps a site's source so the stored subtitles of the current episode show up as extra tracks ("Library: <label>").
 * The panel, auto track and overlay use the wrapper like the source itself.
 */
export function withLibrary(source, library, siteName) {
	let episodeId = null;
	let entries = [];
	let libraryTracks = NO_TRACKS;
	let siteTracks = null;
	let combinedLibraryTracks = null;
	let combined = NO_TRACKS;

	/**
	 * Reads the episode's entries once per episode id; getTracks is sync, so the result shows up on a later call.
	 */
	function refreshOnEpisodeChange() {
		const currentId = source.getEpisodeInfo().videoId;
		if (currentId === episodeId) return;

		episodeId = currentId;
		entries = [];
		libraryTracks = NO_TRACKS;

		library.findForEpisode({ site: siteName, videoId: currentId }).then((found) => {
			if (episodeId !== currentId || !found.length) return;

			entries = found;
			libraryTracks = found.map((entry) => ({ label: `Library: ${entry.label}`, lang: entry.language, libraryId: entry.id }));
		});
	}

	return {
		siteName,

		install: () => source.install(),

		getEpisodeInfo: () => source.getEpisodeInfo(),

		/**
		 * The site's video id, or the episode id while stored entries exist so auto track still runs without site tracks.
		 */
		getVideoId() {
			refreshOnEpisodeChange();

			return source.getVideoId() || (entries.length ? episodeId : '');
		},

		/**
		 * Site tracks plus library tracks; a new array only when either part changed.
		 */
		getTracks() {
			refreshOnEpisodeChange();

			const current = source.getTracks();
			if (!libraryTracks.length) return current;

			if (current !== siteTracks || combinedLibraryTracks !== libraryTracks) {
				siteTracks = current;
				combined = [...current, ...libraryTracks];
				combinedLibraryTracks = libraryTracks;
			}

			return combined;
		},

		async loadCues(track) {
			if (!track.libraryId) return source.loadCues(track);

			const entry = entries.find(({ id }) => id === track.libraryId);
			if (!entry) throw new Error('Stored subtitle not found');

			return parseSrt(entry.srt);
		},
	};
}
