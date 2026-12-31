import { createCueListSection } from '../cueList.js';
import { state } from '../state.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CUES = [
	{ start: 1000, end: 2000, text: 'one' },
	{ start: 3000, end: 4000, text: 'two' },
	{ start: 5000, end: 6000, text: 'three' },
];
const SEGMENTS = [
	{ text: '犬', interactive: true, lookup: '犬', label: 'n5', reading: 'いぬ' },
	{ text: '。', interactive: false, lookup: '', label: null, reading: '' },
];

let observers;
let player;
let languageListeners;
let originalLanguages;

/**
 * Stands in for the browser's IntersectionObserver: tests report which rows are in view.
 */
class FakeObserver {
	constructor(callback) {
		this.callback = callback;
		this.targets = new Set();
		observers.push(this);
	}

	observe(target) {
		this.targets.add(target);
	}

	disconnect() {
		this.targets.clear();
	}

	show(...targets) {
		this.callback(targets.map((target) => ({ target, isIntersecting: true })));
	}
}

function makeFakeLanguage() {
	return { code: 'xx', tokenize: vi.fn(() => SEGMENTS) };
}

function makeSession(language, isReady = true) {
	return { language, isReady, ensureLoaded: vi.fn() };
}

function useLanguage(slot, session) {
	slot.activeLanguage = {
		current: { session },
		onSessionChange: (listener) => languageListeners.push(listener),
		onSwitch: (listener) => languageListeners.push(listener),
	};
}

function mount() {
	const built = createCueListSection({ player });
	built.section.open = true;
	document.body.replaceChildren(built.section);

	return { ...built, rows: () => [...built.section.querySelectorAll('.tm-srt-cue')], observer: () => observers.at(-1) };
}

beforeEach(() => {
	observers = [];
	languageListeners = [];
	originalLanguages = [state.top.activeLanguage, state.bottom.activeLanguage];
	vi.stubGlobal('IntersectionObserver', FakeObserver);
	player = { currentTime: 0, seek: vi.fn(() => true) };
	state.top.cues = CUES;
	state.top.offsetMs = 0;
	state.bottom.cues = [{ start: 0, end: 500, text: 'bottom' }];
	state.bottom.offsetMs = 0;
	useLanguage(state.top, makeSession(makeFakeLanguage(), false));
	useLanguage(state.bottom, makeSession(makeFakeLanguage(), false));
});

afterEach(async () => {
	vi.useRealTimers();
	// jsdom fires the `toggle` event of a `<details>` opened in mount() asynchronously; let it run before the stub goes.
	await new Promise((resolve) => setTimeout(resolve));
	vi.unstubAllGlobals();
	state.top.activeLanguage = originalLanguages[0];
	state.bottom.activeLanguage = originalLanguages[1];
});

describe('cue list', () => {
	it('builds one text-only button per cue of the top slot', () => {
		const { update, rows } = mount();
		update();

		expect(rows().map((row) => [row.tagName, row.textContent])).toEqual([['BUTTON', 'one'], ['BUTTON', 'two'], ['BUTTON', 'three']]);
	});

	it('shows an empty state without cues', () => {
		state.top.cues = [];
		const { section, update, rows } = mount();
		update();

		expect(rows()).toHaveLength(0);
		expect(section.querySelector('.tm-srt-cue-empty')).not.toBeNull();
	});

	it('renders nothing while collapsed or while the panel is hidden', () => {
		const { section, update, rows } = mount();
		section.open = false;
		update();
		expect(rows()).toHaveLength(0);

		section.open = true;
		const panel = document.createElement('div');
		panel.className = 'tm-srt-hidden';
		panel.appendChild(section);
		update();
		expect(rows()).toHaveLength(0);
	});

	it('seeks to the cue start plus the offset plus the nudge', () => {
		state.top.offsetMs = 500;
		const { update, rows } = mount();
		update();

		rows()[1].click();

		expect(player.seek).toHaveBeenCalledWith(3000 + 500 + 30);
	});

	it('highlights the active cue on the tick', () => {
		const { update, rows } = mount();
		player.currentTime = 3500;
		update();

		expect(rows().map((row) => row.classList.contains('tm-srt-cue-active'))).toEqual([false, true, false]);

		player.currentTime = 4500;
		update();
		expect(rows().some((row) => row.classList.contains('tm-srt-cue-active'))).toBe(false);
	});

	it('switches to the bottom slot', () => {
		const { section, update, rows } = mount();
		update();

		section.querySelectorAll('.tm-srt-cue-switch button')[1].click();

		expect(rows().map((row) => row.textContent)).toEqual(['bottom']);
		rows()[0].click();
		expect(player.seek).toHaveBeenCalledWith(0 + 30);
	});

	it('rebuilds when the slot gets new cues', () => {
		const { update, rows } = mount();
		update();

		state.top.cues = [{ start: 0, end: 1, text: 'new' }];
		update();

		expect(rows().map((row) => row.textContent)).toEqual(['new']);
	});

	it('does not follow the active cue within 4 s of a manual scroll', () => {
		vi.useFakeTimers();
		const { section, update, rows } = mount();
		const list = section.querySelector('.tm-srt-cue-list');
		player.currentTime = 1500;
		update();

		// jsdom has no layout; give every row a position so a follow would move the list.
		rows().forEach((row) => {
			row.getBoundingClientRect = () => ({ top: 300 });
		});
		list.scrollTop = 7;
		list.dispatchEvent(new Event('wheel'));
		player.currentTime = 3500;
		update();
		expect(list.scrollTop).toBe(7);

		vi.advanceTimersByTime(4001);
		update();
		expect(list.scrollTop).not.toBe(7);
		vi.useRealTimers();
	});

	it.each(['PageDown', 'ArrowDown', 'Home', 'End'])('does not follow the active cue within 4 s of %s on a focused row', (key) => {
		vi.useFakeTimers();
		const { section, update, rows } = mount();
		const list = section.querySelector('.tm-srt-cue-list');
		player.currentTime = 1500;
		update();

		rows().forEach((row) => {
			row.getBoundingClientRect = () => ({ top: 300 });
		});
		list.scrollTop = 7;
		rows()[0].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
		player.currentTime = 3500;
		update();
		expect(list.scrollTop).toBe(7);

		vi.advanceTimersByTime(4001);
		update();
		expect(list.scrollTop).not.toBe(7);
	});

	it('centres the active row from bounding rects, not from its offset parent', () => {
		const { section, update, rows } = mount();
		const list = section.querySelector('.tm-srt-cue-list');
		update();
		const activeRow = rows()[1];

		// The list sits 500px down the panel and is scrolled by 100px, so offsetTop would be misleading.
		Object.defineProperty(list, 'clientHeight', { value: 200 });
		Object.defineProperty(activeRow, 'offsetHeight', { value: 40 });
		Object.defineProperty(activeRow, 'offsetTop', { value: 900 });
		list.scrollTop = 100;
		list.getBoundingClientRect = () => ({ top: 500 });
		activeRow.getBoundingClientRect = () => ({ top: 750 });
		player.currentTime = 3500;
		update();

		// Row top inside the list = 750 - 500 + 100 = 350; centred = 350 - (200 - 40) / 2 = 270.
		expect(list.scrollTop).toBe(270);
	});

	describe('lazy tokenizing', () => {
		it('tokenizes only the rows in view, without ruby or lookup wiring', () => {
			const language = makeFakeLanguage();
			useLanguage(state.top, makeSession(language));
			const { update, rows, observer } = mount();
			update();

			expect(language.tokenize).not.toHaveBeenCalled();

			observer().show(rows()[0]);

			expect(language.tokenize).toHaveBeenCalledTimes(1);
			expect(rows()[0].querySelector('.tm-label-n5').textContent).toBe('犬');
			expect(rows()[0].querySelector('ruby, [data-lookup]')).toBeNull();
			expect(rows()[1].textContent).toBe('two');
		});

		it('keeps plain text until the language module is ready, then re-renders the visible rows', () => {
			const session = makeSession(makeFakeLanguage(), false);
			useLanguage(state.top, session);
			const { update, rows, observer } = mount();
			update();
			observer().show(rows()[0]);

			expect(rows()[0].textContent).toBe('one');
			expect(session.ensureLoaded).toHaveBeenCalled();

			session.isReady = true;
			languageListeners.forEach((listener) => listener());

			expect(rows()[0].querySelector('.tm-label-n5')).not.toBeNull();
		});
	});
});
