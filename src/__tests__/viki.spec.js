import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakeFetch = vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve('WEBVTT\n\n00:01.000 --> 00:02.000\nHi') }));
const { VikiSource } = await import('../sources/VikiSource.js');

const subtitleUrl = (videoId, lang, extra = '') => `https://api.viki.io/v4/videos/${videoId}/auth_subtitles/${lang}.vtt?app=100000a&stream_id=1&token=abc${extra}`;

let source;

beforeEach(() => {
	globalThis.unsafeWindow = { fetch: fakeFetch, XMLHttpRequest: { prototype: { open: vi.fn() } } };
	fakeFetch.mockClear();
	window.history.pushState({}, '', '/videos/1104236v-some-show');
	source = new VikiSource();
	source.install();
});

afterEach(() => {
	delete globalThis.unsafeWindow;
});

describe('VikiSource hook', () => {
	it('records subtitle requests made through fetch and still performs them', () => {
		unsafeWindow.fetch(subtitleUrl('1104236v', 'en'));

		expect(fakeFetch).toHaveBeenCalledWith(subtitleUrl('1104236v', 'en'));
		expect(source.getTracks()[0]).toEqual({ lang: 'en', label: 'English', url: subtitleUrl('1104236v', 'en') });
	});

	it('records subtitle requests made through XMLHttpRequest', () => {
		unsafeWindow.XMLHttpRequest.prototype.open('GET', subtitleUrl('1104236v', 'ja'));

		expect(source.getTracks()[0].lang).toBe('ja');
	});

	it('offers English and Japanese from the first captured url, with the language swapped', () => {
		unsafeWindow.fetch(subtitleUrl('1104236v', 'zh'));

		expect(source.getTracks().map(({ lang, url, isDerived }) => ({ lang, url, isDerived }))).toEqual([
			{ lang: 'zh', url: subtitleUrl('1104236v', 'zh'), isDerived: undefined },
			{ lang: 'en', url: subtitleUrl('1104236v', 'en'), isDerived: true },
			{ lang: 'ja', url: subtitleUrl('1104236v', 'ja'), isDerived: true },
		]);
	});

	it('replaces a derived track when the player requests that language itself', () => {
		unsafeWindow.fetch(subtitleUrl('1104236v', 'zh'));
		unsafeWindow.fetch(subtitleUrl('1104236v', 'ja', '2'));

		const ja = source.getTracks().filter((track) => track.lang === 'ja');

		expect(ja).toHaveLength(1);
		expect(ja[0].url).toBe(subtitleUrl('1104236v', 'ja', '2'));
		expect(ja[0].isDerived).toBeUndefined();
	});

	it('derives tracks from the manifest token when no subtitle was requested', () => {
		window.history.pushState({}, '', '/videos/1274056v-episode');

		unsafeWindow.fetch('https://manifest-viki.viki.io/v1/1274056v/akamai/main/manifest.mpd?app=100000a&token=abc');

		expect(source.getTracks().map(({ lang, url }) => ({ lang, url }))).toEqual([
			{ lang: 'en', url: 'https://api.viki.io/v4/videos/1274056v/auth_subtitles/en.vtt?app=100000a&token=abc' },
			{ lang: 'ja', url: 'https://api.viki.io/v4/videos/1274056v/auth_subtitles/ja.vtt?app=100000a&token=abc' },
		]);
	});

	it('ignores other requests', () => {
		unsafeWindow.fetch('https://api.viki.io/v4/containers/1c.json?app=100000a');
		unsafeWindow.fetch('https://example.com/videos/1v/subtitles/en.vtt');

		expect(source.getTracks()).toEqual([]);
	});

	it('keeps the same list when the same url is requested again', () => {
		unsafeWindow.fetch(subtitleUrl('1104236v', 'en'));
		const before = source.getTracks();

		unsafeWindow.fetch(subtitleUrl('1104236v', 'en'));

		expect(source.getTracks()).toBe(before);
	});

	it('prefers the video in the page url and falls back to the latest video', () => {
		unsafeWindow.fetch(subtitleUrl('1104236v', 'en'));
		unsafeWindow.fetch(subtitleUrl('999v', 'ja'));

		expect(source.getTracks()[0].lang).toBe('en');

		window.history.pushState({}, '', '/browse');

		expect(source.getTracks()[0].lang).toBe('ja');
	});
});

describe('VikiSource cues', () => {
	it('fetches a track and parses its WebVTT into cues', async () => {
		await expect(source.loadCues({ url: subtitleUrl('1104236v', 'en') })).resolves.toEqual([{ start: 1000, end: 2000, text: 'Hi' }]);
	});

	it('throws on an HTTP error', async () => {
		fakeFetch.mockResolvedValueOnce({ ok: false, status: 403 });

		await expect(source.fetchText({ url: subtitleUrl('1104236v', 'en') })).rejects.toThrow('HTTP 403');
	});
});
