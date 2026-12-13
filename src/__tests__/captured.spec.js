import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../core/gm.js', () => ({ gmRequest: vi.fn(() => Promise.resolve('GM TEXT')) }));

const { gmRequest } = await import('../core/gm.js');
const { CapturedSource } = await import('../sources/CapturedSource.js');
const { IqiyiSource } = await import('../sources/IqiyiSource.js');
const { YoukuSource } = await import('../sources/YoukuSource.js');
const { parseSrt } = await import('../subtitles/srtParser.js');

const fakeFetch = vi.fn();
const okText = (text) => () => Promise.resolve({ ok: true, text: () => Promise.resolve(text) });

const makeSource = (extra = {}) => new CapturedSource({
	parse: parseSrt,
	hostPattern: /(?:^|\.)iqiyi\.com$/,
	videoIdFromPath: (path) => (/\/v_([a-z0-9]+)\.html/.exec(path) || [])[1],
	...extra,
});

let source;

beforeEach(() => {
	fakeFetch.mockReset();
	fakeFetch.mockImplementation(okText('WEBVTT'));
	gmRequest.mockClear();
	globalThis.unsafeWindow = { fetch: fakeFetch, XMLHttpRequest: { prototype: { open: vi.fn() } } };
	window.history.pushState({}, '', '/v_19rrabc.html');
	source = makeSource();
	source.install();
});

afterEach(() => {
	delete globalThis.unsafeWindow;
});

describe('CapturedSource hook', () => {
	it('records subtitle files requested through fetch and still performs the request', () => {
		unsafeWindow.fetch('https://meta.video.iqiyi.com/2024/ab/en_us.srt?qd_uid=1');

		expect(fakeFetch).toHaveBeenCalled();
		expect(source.getTracks()).toEqual([{ lang: 'en', label: 'English', url: 'https://meta.video.iqiyi.com/2024/ab/en_us.srt?qd_uid=1' }]);
	});

	it('records subtitle files requested through XMLHttpRequest and ignores duplicates', () => {
		unsafeWindow.XMLHttpRequest.prototype.open('GET', 'https://meta.video.iqiyi.com/x/ja.vtt');
		unsafeWindow.XMLHttpRequest.prototype.open('GET', 'https://meta.video.iqiyi.com/x/ja.vtt');

		expect(source.getTracks().map((track) => track.lang)).toEqual(['ja']);
	});

	it('labels tracks without a recognisable language by position', () => {
		unsafeWindow.fetch('https://meta.video.iqiyi.com/x/abc123.srt');

		expect(source.getTracks()[0]).toMatchObject({ lang: '', label: 'Subtitle 1' });
	});

	it('detects the language of a track from its content when the URL has none', async () => {
		fakeFetch.mockImplementation(okText('1\n00:00:01,000 --> 00:00:02,000\nHello there.\n'));
		unsafeWindow.fetch('https://meta.video.iqiyi.com/x/abc123.srt');

		await vi.waitFor(() => expect(source.getTracks()[0]).toMatchObject({ lang: 'en', label: 'English' }));
	});

	it('ignores other hosts and non-subtitle files', () => {
		unsafeWindow.fetch('https://example.com/en.vtt');
		unsafeWindow.fetch('https://meta.video.iqiyi.com/video.mp4');

		expect(source.getTracks()).toEqual([]);
	});

	describe('getVideoId', () => {
		const tracks = [{ lang: 'en', label: 'English', url: 'https://meta.video.iqiyi.com/x/en.srt' }];

		it('prefers the id from the page path when it has tracks', () => {
			source.videoTracks = { '19rrabc': tracks, other: [] };
			source.latestVideoId = 'other';

			expect(source.getVideoId()).toBe('19rrabc');
		});

		it('does not fall back to another video when the path id has no tracks yet', () => {
			source.videoTracks = { other: tracks };
			source.latestVideoId = 'other';

			expect(source.getVideoId()).toBe('');
			expect(source.getTracks()).toEqual([]);
		});

		it('falls back to the latest video id when the path carries no id', () => {
			window.history.pushState({}, '', '/');
			source.videoTracks = { other: tracks };
			source.latestVideoId = 'other';

			expect(source.getVideoId()).toBe('other');
		});

		it('falls back to the shared "current" id', () => {
			window.history.pushState({}, '', '/');
			source.videoTracks = { current: tracks };

			expect(source.getVideoId()).toBe('current');
		});
	});

	describe('fetchText', () => {
		const track = { url: 'https://example.com/en.vtt' };

		it('returns the page fetch text without using the GM request', async () => {
			expect(await source.fetchText(track)).toBe('WEBVTT');
			expect(gmRequest).not.toHaveBeenCalled();
		});

		it('falls back to the GM request when fetch throws', async () => {
			fakeFetch.mockImplementationOnce(() => Promise.reject(new TypeError('CORS')));

			expect(await source.fetchText(track)).toBe('GM TEXT');
			expect(gmRequest).toHaveBeenCalledWith(track.url);
		});

		it('falls back to the GM request when fetch returns a non-OK response', async () => {
			fakeFetch.mockImplementationOnce(() => Promise.resolve({ ok: false }));

			expect(await source.fetchText(track)).toBe('GM TEXT');
		});
	});
});

describe('site formats', () => {
	it('IqiyiSource captures meta.video XML files and parses them into cues', async () => {
		const iqiyi = new IqiyiSource();
		iqiyi.install();
		window.history.pushState({}, '', '/play/abc-1xyz');
		fakeFetch.mockImplementation(okText('<xml><dia><st>1000</st><et>2000</et><sub>Hi</sub></dia></xml>'));

		unsafeWindow.fetch('https://meta.video.iqiyi.com/20261119/53/7f/abc.xml?qd_uid=0&lid=3');
		unsafeWindow.fetch('https://www.iqiyi.com/config.xml');

		expect(iqiyi.getTracks().map((track) => track.url)).toEqual(['https://meta.video.iqiyi.com/20261119/53/7f/abc.xml?qd_uid=0&lid=3']);
		await expect(iqiyi.loadCues(iqiyi.getTracks()[0])).resolves.toEqual([{ start: 1000, end: 2000, text: 'Hi' }]);
	});

	it('YoukuSource parses ASS files into cues', async () => {
		const youku = new YoukuSource();
		const ass = '[Script Info]\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.00,s,,0,0,0,,Hi';
		fakeFetch.mockImplementation(okText(ass));

		await expect(youku.loadCues({ url: 'https://sub.ykimg.com/a.ass' })).resolves.toEqual([{ start: 1000, end: 2000, text: 'Hi' }]);
	});
});
