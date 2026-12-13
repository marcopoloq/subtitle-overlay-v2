import { LanguageSession } from '../languages/LanguageSession.js';
import { NoLanguage } from '../languages/NoLanguage.js';
import { state } from '../state.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCaptions, renderSegments, updateCaptions } from '../captions.js';

const SEGMENTS = [
	{ text: '犬', interactive: true, lookup: '犬', label: 'n5', reading: 'いぬ' },
	{ text: 'が', interactive: true, lookup: 'が', label: null, reading: '' },
	{ text: '。', interactive: false, lookup: '', label: null, reading: '' },
];

/**
 * Stands in for a language module: the renderer only uses this API.
 */
function makeFakeLanguage({ loadError = null } = {}) {
	return {
		code: 'xx',
		labels: [{ key: 'n5', name: 'Easy', color: '#0f0' }],
		load: vi.fn(async () => {
			if (loadError) throw loadError;
		}),
		tokenize: vi.fn(() => SEGMENTS),
		lookup: vi.fn(async () => []),
		getPrefetchBudget: () => Infinity,
	};
}

let overlay;
let player;
let popup;

/**
 * Gives a slot an active language with the given session and cache (the only parts the renderer uses).
 */
function useLanguage(slot, session, cache = { prefetch: vi.fn() }) {
	const entry = { session, cache };
	slot.activeLanguage = { current: entry };

	return entry;
}

beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	document.body.replaceChildren();
	state.top.cues = [{ start: 1000, end: 2000, text: '犬が。' }, { start: 3000, end: 4000, text: 'next' }];
	state.top.lastCueIndex = -1;
	state.bottom.cues = [{ start: 1000, end: 2000, text: 'dog' }];
	state.bottom.lastCueIndex = -1;
	state.top.offsetMs = 0;
	state.bottom.offsetMs = 0;
	useLanguage(state.top, new LanguageSession(new NoLanguage()));
	useLanguage(state.bottom, new LanguageSession(new NoLanguage()));

	popup = { open: vi.fn(), scheduleClose: vi.fn() };
	player = { currentTime: 1500, getCaptionFrame: () => null };
	overlay = document.createElement('div');
	const captions = createCaptions(null, popup);
	overlay.appendChild(captions.container);
	document.body.appendChild(overlay);
});

const topCaption = () => overlay.querySelector('.tm-srt-caption-top');
const bottomCaption = () => overlay.querySelector('.tm-srt-caption-bottom');
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('renderSegments', () => {
	it('renders labelled words with ruby and plain symbols', () => {
		const container = document.createElement('div');
		container.appendChild(renderSegments(SEGMENTS));

		const word = container.querySelector('.tm-srt-word.tm-label-n5');
		expect(word.dataset.lookup).toBe('犬');
		expect(word.querySelector('ruby rt').textContent).toBe('いぬ');
		expect(container.querySelectorAll('.tm-srt-word')).toHaveLength(2);
		expect(container.querySelector('.tm-srt-word:nth-child(2)').className).toBe('tm-srt-word');
		expect(container.textContent).toBe('犬いぬが。');
	});
});

describe('updateCaptions with a language module', () => {
	it('shows plain text first, then segments once the module has loaded', async () => {
		const language = makeFakeLanguage();
		const session = new LanguageSession(language);
		const interactive = useLanguage(state.top, session, { prefetch: vi.fn(async () => {}) });
		session.subscribe(() => {
			state.top.lastCueIndex = -1;
		});

		updateCaptions(overlay, player);
		expect(topCaption().textContent).toBe('犬が。');
		expect(topCaption().querySelector('.tm-srt-word')).toBeNull();

		await flush();
		updateCaptions(overlay, player);

		expect(topCaption().querySelectorAll('.tm-srt-word')).toHaveLength(2);
		expect(interactive.cache.prefetch).toHaveBeenCalledWith(['犬', 'が', '犬', 'が']);
	});

	it('keeps plain text on a failed load and retries on a later cue', async () => {
		const language = makeFakeLanguage({ loadError: new Error('offline') });
		const session = new LanguageSession(language);
		useLanguage(state.top, session);

		updateCaptions(overlay, player);
		await flush();

		expect(session.status).toBe('error');
		expect(session.errorMessage).toBe('offline');
		expect(topCaption().textContent).toBe('犬が。');

		player.currentTime = 3500;
		updateCaptions(overlay, player);

		expect(language.load).toHaveBeenCalledTimes(2);
		expect(topCaption().textContent).toBe('next');
	});

	it('renders the bottom slot with its own language, independent of the top slot', async () => {
		const session = new LanguageSession(makeFakeLanguage());
		const bottom = useLanguage(state.bottom, session);
		session.ensureLoaded();
		await flush();

		updateCaptions(overlay, player);

		expect(bottomCaption().querySelectorAll('.tm-srt-word')).toHaveLength(2);
		expect(topCaption().querySelector('.tm-srt-word')).toBeNull();
		expect(bottom.cache.prefetch).toHaveBeenCalledWith(['犬', 'が']);
	});

	it('applies each slot\'s own manual offset', () => {
		state.top.offsetMs = 1000;
		player.currentTime = 1500;

		updateCaptions(overlay, player);

		expect(topCaption().textContent).toBe('');
		expect(bottomCaption().textContent).toBe('dog');

		state.top.offsetMs = 0;
		state.bottom.offsetMs = 1000;
		state.top.lastCueIndex = -2;
		state.bottom.lastCueIndex = -2;
		updateCaptions(overlay, player);

		expect(topCaption().textContent).toBe('犬が。');
		expect(bottomCaption().textContent).toBe('');
	});
});

describe('word events', () => {
	it.each([['top', state.top], ['bottom', state.bottom]])('opens the popup on hover and click in the %s caption and schedules a close on leaving a word', (name, slot) => {
		const caption = overlay.querySelector(`.tm-srt-caption-${name}`);
		caption.appendChild(renderSegments(SEGMENTS));
		const word = caption.querySelector('.tm-srt-word');

		word.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
		word.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		word.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));

		expect(popup.open.mock.calls).toEqual([[word, slot], [word, slot, true]]);
		expect(popup.scheduleClose).toHaveBeenCalledTimes(1);
	});
});

describe('bottom caption height', () => {
	it('reserves two lines while the bottom track has cues, and none without', () => {
		updateCaptions(overlay, player);
		expect(bottomCaption().classList.contains('tm-srt-fixed-lines')).toBe(true);

		state.bottom.cues = [];
		updateCaptions(overlay, player);
		expect(bottomCaption().classList.contains('tm-srt-fixed-lines')).toBe(false);
	});
});

describe('hidden bottom caption', () => {
	beforeEach(() => {
		state.isBottomHidden = false;
	});

	it('hides and shows the bottom caption while the cursor keeps running', () => {
		updateCaptions(overlay, player);
		expect(bottomCaption().classList.contains('tm-srt-concealed')).toBe(false);
		expect(bottomCaption().textContent).toBe('dog');

		state.isBottomHidden = true;
		player.currentTime = 3500;
		state.bottom.cues = [...state.bottom.cues, { start: 3000, end: 4000, text: 'cat' }];
		updateCaptions(overlay, player);

		expect(bottomCaption().classList.contains('tm-srt-concealed')).toBe(true);
		expect(bottomCaption().textContent).toBe('cat');
		expect(state.bottom.lastCueIndex).toBe(1);
		expect(topCaption().classList.contains('tm-srt-reserved')).toBe(true);

		state.isBottomHidden = false;
		updateCaptions(overlay, player);

		expect(bottomCaption().classList.contains('tm-srt-concealed')).toBe(false);
		expect(topCaption().classList.contains('tm-srt-reserved')).toBe(true);
	});

	it('survives clearing the slot', () => {
		state.isBottomHidden = true;
		state.bottom.cues = [];
		updateCaptions(overlay, player);

		expect(state.isBottomHidden).toBe(true);
	});
});
