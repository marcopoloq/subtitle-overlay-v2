import { ActiveLanguage } from '../languages/ActiveLanguage.js';
import { addStyles } from '../styles.js';
import { NoLanguage } from '../languages/NoLanguage.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAllLabels, getLanguage, getLanguageOptions, readLanguageCode, saveLanguageCode } from '../languages/registry.js';

const tokenizeJapanese = vi.fn(() => [{ surface_form: '犬', pos: '名詞', basic_form: '犬', reading: 'イヌ' }]);
const buildTokenizer = vi.fn(async () => ({ tokenize: tokenizeJapanese }));

vi.mock('../languages/japanese/tokenizer.js', () => ({ createTokenizer: (...args) => buildTokenizer(...args) }));
vi.mock('../languages/japanese/jlptWords.js', () => ({ loadJlptWords: async () => ({ N5: '犬' }) }));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
	localStorage.clear();
	buildTokenizer.mockClear();
});

describe('language registry', () => {
	it('registers none and ja with one instance per code', () => {
		expect(getLanguageOptions()).toEqual([{ code: 'none', name: 'None' }, { code: 'ja', name: 'JP' }]);
		expect(getLanguage('none')).toBeInstanceOf(NoLanguage);
		expect(getLanguage('ja')).toBe(getLanguage('ja'));
		expect(() => getLanguage('xx')).toThrow('No language module for "xx".');
	});

	it('merges the labels of all languages', () => {
		expect(getAllLabels().map((label) => label.key)).toEqual(getLanguage('ja').labels.map((label) => label.key));
	});
});

describe('NoLanguage', () => {
	it('keeps the text, has no labels and looks nothing up', async () => {
		const language = new NoLanguage();

		await expect(language.load()).resolves.toBeUndefined();
		expect(language.labels).toEqual([]);
		expect(language.tokenize('犬が。')).toEqual([{ text: '犬が。', interactive: false, lookup: '', label: null, reading: '' }]);
		await expect(language.lookup('犬')).resolves.toEqual([]);
	});
});

describe('language persistence', () => {
	it('defaults to JP on top and None on the bottom, restores a saved code and ignores an unknown one', () => {
		expect(readLanguageCode('top')).toBe('ja');
		expect(readLanguageCode('bottom')).toBe('none');

		saveLanguageCode('top', 'none');
		saveLanguageCode('bottom', 'ja');
		expect(readLanguageCode('top')).toBe('none');
		expect(readLanguageCode('bottom')).toBe('ja');

		localStorage.setItem('tm-subtitle-overlay-v2:language:top', 'xx');
		expect(readLanguageCode('top')).toBe('ja');
	});

	it('falls back to JP without throwing when storage is unavailable', () => {
		vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
			throw new Error('denied');
		});
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new Error('denied');
		});

		expect(readLanguageCode('top')).toBe('ja');
		expect(readLanguageCode('bottom')).toBe('none');
		expect(() => saveLanguageCode('top', 'none')).not.toThrow();

		vi.restoreAllMocks();
	});
});

describe('label CSS', () => {
	afterEach(() => {
		document.head.replaceChildren();
	});

	it('has the JP colours although the initial language is None', () => {
		addStyles(getAllLabels());

		const [{ key, color }] = getLanguage('ja').labels;
		expect(document.querySelector('#tm-external-srt-style').textContent).toContain(`.tm-label-${key} { color: ${color}; }`);
	});
});

describe('ActiveLanguage', () => {
	const makeActive = (code, slotName = 'top') => new ActiveLanguage(slotName, code, { createCache: () => ({ get: vi.fn(), prefetch: vi.fn() }) });

	it('starting on None never builds the dictionary', async () => {
		const active = makeActive('none');

		active.current.session.ensureLoaded();
		await flush();

		expect(active.current.session.isReady).toBe(true);
		expect(buildTokenizer).not.toHaveBeenCalled();
	});

	it('switching saves the code, notifies, and reuses the instances when switching back', async () => {
		const active = makeActive('none');
		const switched = vi.fn();
		active.onSwitch(switched);
		const noneEntry = active.current;

		active.select('ja');
		active.current.session.ensureLoaded();
		await flush();
		active.select('none');
		active.select('ja');
		active.current.session.ensureLoaded();
		await flush();

		expect(localStorage.getItem('tm-subtitle-overlay-v2:language:top')).toBe('ja');
		expect(localStorage.getItem('tm-subtitle-overlay-v2:language:bottom')).toBeNull();
		expect(switched).toHaveBeenCalledTimes(3);
		expect(active.entryOf('none')).toBe(noneEntry);
		expect(active.current.session.language).toBe(getLanguage('ja'));
		expect(buildTokenizer).toHaveBeenCalledTimes(1);
	});

	it('does nothing when the active language is selected again', () => {
		const active = makeActive('ja');
		const switched = vi.fn();
		active.onSwitch(switched);

		active.select('ja');

		expect(switched).not.toHaveBeenCalled();
	});

	it('reports status changes of the active session only', async () => {
		const active = makeActive('none');
		const listener = vi.fn();
		active.onSessionChange(listener);

		active.entryOf('ja').session.ensureLoaded();
		await flush();
		expect(listener).not.toHaveBeenCalled();

		active.current.session.ensureLoaded();
		expect(listener).toHaveBeenCalled();
	});
});

describe('overlay language switch', () => {
	let overlayModule;
	let state;
	let player;
	let site;

	beforeEach(async () => {
		vi.resetModules();
		document.body.replaceChildren();
		overlayModule = await import('../overlay.js');
		state = (await import('../state.js')).state;
		state.top.cues = [{ start: 1000, end: 2000, text: '犬' }];
		state.top.lastCueIndex = -1;
		state.bottom.cues = [];
		player = { currentTime: 1500, isPaused: false, getCaptionFrame: () => null, pause: vi.fn(), play: vi.fn() };
		site = { name: 'Test', player, source: { getTracks: () => [], getVideoId: () => 'v' } };
	});

	const topCaption = () => document.querySelector('.tm-srt-caption-top');
	const tick = () => overlayModule.updateOverlay(site);
	const bottomCaption = () => document.querySelector('.tm-srt-caption-bottom');
	const choose = (slotName, code) => {
		const title = slotName === 'top' ? 'Top track' : 'Bottom track';
		const section = [...document.querySelectorAll('details')].find((details) => details.querySelector('summary').textContent === title);
		const select = [...section.querySelectorAll('select')].find((element) => element.querySelector('option[value="none"]'));
		select.value = code;
		select.dispatchEvent(new Event('change'));
	};

	it('shows plain text on None without loading the dictionary, then segments after switching to JP', async () => {
		overlayModule.createOverlay(site);
		choose('top', 'none');
		tick();
		await flush();
		tick();

		expect(topCaption().textContent).toBe('犬');
		expect(topCaption().querySelector('.tm-srt-word')).toBeNull();
		expect(buildTokenizer).not.toHaveBeenCalled();

		choose('top', 'ja');
		tick();
		await flush();
		tick();

		expect(buildTokenizer).toHaveBeenCalledTimes(1);
		expect(topCaption().querySelector('.tm-srt-word')).not.toBeNull();
	});

	it('re-renders the cue as plain text and closes a pinned popup when switching to None', async () => {
		overlayModule.createOverlay(site);
		tick();
		await flush();
		tick();
		const word = topCaption().querySelector('.tm-srt-word');
		word.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(document.querySelector('.tm-srt-popup')).not.toBeNull();
		expect(player.pause).toHaveBeenCalled();

		choose('top', 'none');
		tick();

		expect(document.querySelector('.tm-srt-popup')).toBeNull();
		expect(player.play).toHaveBeenCalledTimes(1);
		expect(topCaption().querySelector('.tm-srt-word')).toBeNull();
		expect(topCaption().textContent).toBe('犬');
	});

	it('gives the bottom slot its own language, defaulting to None', async () => {
		state.bottom.cues = [{ start: 1000, end: 2000, text: '犬' }];
		overlayModule.createOverlay(site);
		tick();
		await flush();
		tick();

		expect(state.bottom.activeLanguage.code).toBe('none');
		expect(bottomCaption().querySelector('.tm-srt-word')).toBeNull();
		expect(topCaption().querySelector('.tm-srt-word')).not.toBeNull();

		choose('bottom', 'ja');
		tick();
		await flush();
		tick();

		expect(bottomCaption().querySelector('.tm-srt-word')).not.toBeNull();
		expect(localStorage.getItem('tm-subtitle-overlay-v2:language:bottom')).toBe('ja');
		expect(localStorage.getItem('tm-subtitle-overlay-v2:language:top')).toBeNull();
		expect(buildTokenizer).toHaveBeenCalledTimes(1);
	});

	it('closes the popup only when the switched slot owns the open word', async () => {
		overlayModule.createOverlay(site);
		tick();
		await flush();
		tick();
		topCaption().querySelector('.tm-srt-word').dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(document.querySelector('.tm-srt-popup')).not.toBeNull();

		choose('bottom', 'ja');
		expect(document.querySelector('.tm-srt-popup')).not.toBeNull();
		expect(player.play).not.toHaveBeenCalled();

		choose('top', 'none');
		expect(document.querySelector('.tm-srt-popup')).toBeNull();
		expect(player.play).toHaveBeenCalledTimes(1);
	});
});
