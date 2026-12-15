import { CapturedSource } from '../sources/CapturedSource.js';
import { createAutoTrack } from '../autoTrack.js';
import { NetflixSource } from '../sources/NetflixSource.js';
import { SubtitleLibrary } from '../library/SubtitleLibrary.js';
import { withLibrary } from '../library/withLibrary.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SRT = '1\n00:00:01,000 --> 00:00:02,500\nこんにちは\n';

function record(site, videoId, language, label = language) {
	return { id: `${site}:${videoId}:${language}`, site, videoId, language, label, srt: SRT };
}

/**
 * Fake store with the `byVideo` index over ['site', 'videoId'].
 */
function makeStore(records) {
	return {
		getAllFromIndex: vi.fn(async (index, [site, videoId]) => records.filter((entry) => entry.site === site && entry.videoId === videoId)),
	};
}

class FakeSource {
	constructor(videoId = '') {
		this.episodeId = videoId;
		this.tracks = [];
		this.loadCues = vi.fn(async () => []);
		this.install = vi.fn();
	}

	getVideoId() {
		return this.tracks.length ? this.episodeId : '';
	}

	getEpisodeInfo() {
		return { videoId: this.episodeId };
	}

	getTracks() {
		return this.tracks;
	}
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('SubtitleLibrary.findForEpisode', () => {
	it('finds every language of one episode', async () => {
		const library = new SubtitleLibrary(makeStore([record('netflix', '1', 'ja'), record('netflix', '1', 'en'), record('netflix', '2', 'ja')]));

		const found = await library.findForEpisode({ site: 'netflix', videoId: '1' });

		expect(found.map((entry) => entry.language)).toEqual(['ja', 'en']);
	});

	it('does not mix the same id on two sites', async () => {
		const library = new SubtitleLibrary(makeStore([record('netflix', '1', 'ja'), record('viki', '1', 'en')]));

		expect((await library.findForEpisode({ site: 'viki', videoId: '1' })).map((entry) => entry.id)).toEqual(['viki:1:en']);
	});

	it('returns empty for an empty id, an empty database or a failing store', async () => {
		const store = makeStore([]);

		expect(await new SubtitleLibrary(store).findForEpisode({ site: 'netflix', videoId: '' })).toEqual([]);
		expect(store.getAllFromIndex).not.toHaveBeenCalled();
		expect(await new SubtitleLibrary(store).findForEpisode({ site: 'netflix', videoId: '1' })).toEqual([]);
		expect(await new SubtitleLibrary({ getAllFromIndex: async () => {
			throw new Error('x');
		} }).findForEpisode({ site: 'netflix', videoId: '1' })).toEqual([]);
	});
});

describe('withLibrary', () => {
	let source;

	function wrap(records = [record('netflix', '1', 'ja', 'Japanese')]) {
		return withLibrary(source, new SubtitleLibrary(makeStore(records)), 'netflix');
	}

	beforeEach(() => {
		source = new FakeSource('1');
		source.tracks = [{ label: 'English', url: 'u', lang: 'en' }];
	});

	it('adds library tracks after the site tracks', async () => {
		const wrapped = wrap();
		wrapped.getTracks();
		await settle();

		expect(wrapped.getTracks()).toEqual([source.tracks[0], { label: 'Library: Japanese', lang: 'ja', libraryId: 'netflix:1:ja' }]);
	});

	it('returns the same array while nothing changed, and a new one when the site tracks change', async () => {
		const wrapped = wrap();
		wrapped.getTracks();
		await settle();

		const first = wrapped.getTracks();
		expect(wrapped.getTracks()).toBe(first);

		source.tracks = [...source.tracks, { label: 'Dutch', url: 'v', lang: 'nl' }];
		expect(wrapped.getTracks()).not.toBe(first);
		expect(wrapped.getTracks()).toHaveLength(3);
	});

	it('returns the site array itself when the library is empty', async () => {
		const wrapped = wrap([]);
		wrapped.getTracks();
		await settle();

		expect(wrapped.getTracks()).toBe(source.tracks);
	});

	it('parses the stored SRT for library tracks and delegates site tracks', async () => {
		const wrapped = wrap();
		wrapped.getTracks();
		await settle();
		const [siteTrack, libraryTrack] = wrapped.getTracks();

		expect(await wrapped.loadCues(libraryTrack)).toEqual([{ start: 1000, end: 2500, text: 'こんにちは' }]);
		await wrapped.loadCues(siteTrack);
		expect(source.loadCues).toHaveBeenCalledWith(siteTrack);
	});

	it('falls back to the episode id for getVideoId only while entries exist', async () => {
		source.tracks = [];
		const wrapped = wrap();

		expect(wrapped.getVideoId()).toBe('');
		await settle();
		expect(wrapped.getVideoId()).toBe('1');

		const empty = withLibrary(source, new SubtitleLibrary(makeStore([])), 'netflix');
		empty.getVideoId();
		await settle();
		expect(empty.getVideoId()).toBe('');
	});

	it('reads the library again after an episode change and drops the old entries', async () => {
		const wrapped = wrap([record('netflix', '1', 'ja', 'Japanese'), record('netflix', '2', 'ja', 'Japanese')]);
		wrapped.getTracks();
		await settle();

		source.episodeId = '2';
		source.tracks = [];
		expect(wrapped.getTracks()).toBe(source.tracks);
		await settle();

		expect(wrapped.getTracks().map((track) => track.libraryId)).toEqual(['netflix:2:ja']);
	});

	it('lets auto track re-select the Library label on the next episode', async () => {
		source.tracks = [];
		const wrapped = wrap([record('netflix', '1', 'ja', 'Japanese'), record('netflix', '2', 'ja', 'Japanese')]);
		const select = document.createElement('select');
		const autoTrack = createAutoTrack('top', select, wrapped);
		const fill = () => {
			select.replaceChildren(new Option('Select', ''), ...wrapped.getTracks().map((track, index) => new Option(track.label, String(index))));
		};

		localStorage.setItem('tm-subtitle-overlay-v2:auto-track:top', 'Library: Japanese');
		const changed = vi.fn();
		select.addEventListener('change', changed);

		for (const id of ['1', '2']) {
			source.episodeId = id;
			wrapped.getVideoId();
			await settle();
			fill();
			autoTrack.apply();
		}

		expect(changed).toHaveBeenCalledTimes(2);
		expect(select.selectedOptions[0].textContent).toBe('Library: Japanese');
		localStorage.clear();
	});
});

describe('getEpisodeInfo', () => {
	it('gives the URL watch id on Netflix', () => {
		window.history.pushState({}, '', '/watch/80107103');

		expect(new NetflixSource().getEpisodeInfo()).toEqual({ videoId: '80107103' });
	});

	it("turns the captured source's 'current' id into ''", () => {
		window.history.pushState({}, '', '/');
		const source = new CapturedSource({ parse: () => [], hostPattern: /./, videoIdFromPath: () => '' });
		source.videoTracks.current = [{ label: 'x', url: 'u', lang: '' }];

		expect(source.getVideoId()).toBe('current');
		expect(source.getEpisodeInfo()).toEqual({ videoId: '' });
	});
});
