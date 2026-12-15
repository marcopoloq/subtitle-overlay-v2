import { parseYoutubeJson3 } from '../subtitles/youtubeParser.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakeFetch = vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve('{"events":[{"tStartMs":1000,"dDurationMs":500,"segs":[{"utf8":"Hi"}]}]}') }));
const { YouTubeSource } = await import('../sources/YouTubeSource.js');

const timedTextUrl = (videoId, lang, extra = '') => `https://www.youtube.com/api/timedtext?v=${videoId}&lang=${lang}&fmt=srv3&pot=abc${extra}`;
const jsonUrl = (videoId, lang, extra = '') => `https://www.youtube.com/api/timedtext?v=${videoId}&lang=${lang}&fmt=json3&pot=abc${extra}`;

let source;

beforeEach(() => {
	globalThis.unsafeWindow = {
		fetch: fakeFetch,
		XMLHttpRequest: { prototype: { open: vi.fn() } },
		document: { getElementById: () => null },
	};
	fakeFetch.mockClear();
	window.history.pushState({}, '', '/watch?v=abc123');
	source = new YouTubeSource();
	source.install();
});

afterEach(() => {
	delete globalThis.unsafeWindow;
});

const playerWith = (videoId, tracks, extra = {}) => ({
	getPlayerResponse: () => ({ videoDetails: { videoId }, captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } } }),
	...extra,
});

describe('YouTubeSource tracks', () => {
	it('lists the player response tracks, marking auto-generated captions', () => {
		unsafeWindow.document.getElementById = () => playerWith('abc123', [{ languageCode: 'en' }, { languageCode: 'ja', kind: 'asr' }]);

		expect(source.getTracks()).toEqual([
			{ lang: 'en', label: 'English', isAuto: false },
			{ lang: 'ja', label: 'Japanese (auto)', isAuto: true },
		]);
		expect(source.getVideoId()).toBe('abc123');
	});

	it('keeps the same list on later calls', () => {
		unsafeWindow.document.getElementById = () => playerWith('abc123', [{ languageCode: 'en' }]);

		expect(source.getTracks()).toBe(source.getTracks());
	});

	it('ignores a player response of another video', () => {
		unsafeWindow.document.getElementById = () => playerWith('old', [{ languageCode: 'ja' }]);

		expect(source.getTracks()).toEqual([]);
		expect(source.getEpisodeInfo()).toEqual({ videoId: 'abc123' });
	});
});

describe('YouTubeSource cues', () => {
	it('records the player token, still performs the request, and fetches json3 with it', async () => {
		unsafeWindow.fetch(timedTextUrl('abc123', 'en'));
		unsafeWindow.fetch('https://example.com/api/timedtext?v=abc123&lang=en&pot=x');

		expect(fakeFetch).toHaveBeenCalledWith(timedTextUrl('abc123', 'en'));
		await expect(source.loadCues({ lang: 'ja', isAuto: false })).resolves.toEqual([{ start: 1000, end: 1500, text: 'Hi' }]);
		expect(fakeFetch).toHaveBeenLastCalledWith(jsonUrl('abc123', 'ja'), { credentials: 'include' });
	});

	it('makes the player load the track for its token when none was captured', async () => {
		const setOption = vi.fn(() => unsafeWindow.fetch(timedTextUrl('abc123', 'en')));
		const toggleSubtitles = vi.fn();
		unsafeWindow.document.getElementById = () => ({ isSubtitlesOn: () => false, setOption, toggleSubtitles });

		await source.loadCues({ lang: 'ja', isAuto: true });

		expect(setOption).toHaveBeenCalledWith('captions', 'track', { languageCode: 'ja', kind: 'asr' });
		expect(fakeFetch).toHaveBeenLastCalledWith(`${jsonUrl('abc123', 'ja')}&kind=asr`, { credentials: 'include' });
		expect(toggleSubtitles).toHaveBeenCalled();
	});

	it('throws on an HTTP error or an empty body', async () => {
		unsafeWindow.fetch(timedTextUrl('abc123', 'en'));

		fakeFetch.mockResolvedValueOnce({ ok: false, status: 403 });
		await expect(source.fetchText({ lang: 'en' })).rejects.toThrow('HTTP 403');

		fakeFetch.mockResolvedValueOnce({ ok: true, text: () => Promise.resolve('') });
		await expect(source.fetchText({ lang: 'en' })).rejects.toThrow('Empty');
	});
});

describe('parseYoutubeJson3', () => {
	it('joins segments, drops empty events and tolerates bad input', () => {
		const json = JSON.stringify({
			events: [
				{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: 'a' }, { utf8: 'b\nc' }] },
				{ tStartMs: 1000, dDurationMs: 500, segs: [{ utf8: '\n' }] },
				{ tStartMs: 2000, dDurationMs: 500 },
			],
		});

		expect(parseYoutubeJson3(json)).toEqual([{ start: 0, end: 1000, text: 'ab\nc' }]);
		expect(parseYoutubeJson3('not json')).toEqual([]);
	});
});
