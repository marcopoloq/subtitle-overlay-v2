import { Popup } from '../popup/Popup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderCompactEntry, renderFullEntries } from '../popup/popupRender.js';

const ENTRIES = [
	{ word: '食べ物', reading: 'たべもの', meanings: [{ partOfSpeech: 'Noun', glosses: ['food'] }] },
	{
		word: '食べる',
		reading: 'たべる',
		meanings: [
			{ partOfSpeech: 'Verb', glosses: ['to eat', 'to consume', 'to have', 'to dine'] },
			{ partOfSpeech: '', glosses: ['to live on'] },
			{ partOfSpeech: '', glosses: ['three'] },
			{ partOfSpeech: '', glosses: ['four'] },
		],
	},
];

describe('popup rendering', () => {
	it('shows the matching entry with three meanings of three glosses in the compact view', () => {
		const html = renderCompactEntry('食べる', ENTRIES);

		expect(html.querySelector('.tm-srt-popup-title').textContent).toBe('食べる');
		expect(html.querySelector('.tm-srt-popup-reading').textContent).toBe('たべる');
		expect([...html.querySelectorAll('li')].map((item) => item.textContent)).toEqual(['to eat, to consume, to have', 'to live on', 'three']);
	});

	it('shows every entry and meaning with the part of speech in the full view', () => {
		const html = renderFullEntries('食べる', ENTRIES);

		expect(html.querySelectorAll('.tm-srt-popup-entry')).toHaveLength(2);
		expect(html.textContent).toContain('Verb');
		expect(html.textContent).toContain('to eat; to consume; to have; to dine');
		expect(html.querySelectorAll('li')).toHaveLength(5);
	});

	it('says so when there is no result', () => {
		expect(renderCompactEntry('x', []).textContent).toContain('No dictionary result.');
		expect(renderFullEntries('x', []).textContent).toContain('No dictionary result.');
	});
});

describe('Popup', () => {
	let overlay;
	let player;
	let cache;
	let popup;
	let word;

	const makeWord = (key) => {
		const element = document.createElement('span');
		element.dataset.lookup = key;
		overlay.appendChild(element);

		return element;
	};

	beforeEach(() => {
		vi.useFakeTimers();
		document.body.replaceChildren();
		overlay = document.createElement('div');
		document.body.appendChild(overlay);
		player = { isPaused: false, pause: vi.fn(), play: vi.fn() };
		cache = { get: vi.fn(async () => ENTRIES) };
		popup = new Popup({ overlay, player, cache });
		word = makeWord('食べる');
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('pauses on open and resumes on close only when it was playing', async () => {
		await popup.open(word);

		expect(player.pause).toHaveBeenCalledTimes(1);
		expect(overlay.querySelector('.tm-srt-popup .tm-srt-popup-title').textContent).toBe('食べる');

		popup.close();
		expect(player.play).toHaveBeenCalledTimes(1);

		player.isPaused = true;
		await popup.open(word);
		popup.close();
		expect(player.play).toHaveBeenCalledTimes(1);
	});

	it('pauses once while moving between words', async () => {
		await popup.open(word);
		await popup.open(makeWord('犬'));

		expect(player.pause).toHaveBeenCalledTimes(1);
		expect(cache.get).toHaveBeenCalledWith('犬');
	});

	it('closes a hover popup after a delay but keeps a pinned one', async () => {
		await popup.open(word);
		popup.scheduleClose();
		vi.advanceTimersByTime(200);
		expect(popup.isOpen).toBe(false);

		await popup.open(word, true);
		expect(overlay.querySelector('.tm-srt-popup-large')).not.toBeNull();
		popup.scheduleClose();
		vi.advanceTimersByTime(200);
		expect(popup.isOpen).toBe(true);
	});

	it('ignores hover while pinned and unpins with a second click, leaving the player paused', async () => {
		await popup.open(word, true);
		await popup.open(makeWord('犬'));
		expect(popup.word).toBe(word);

		await popup.open(word, true);
		expect(popup.isOpen).toBe(false);
		expect(player.play).not.toHaveBeenCalled();
	});

	it('shows an error line when the lookup fails', async () => {
		cache.get.mockRejectedValue(new Error('rate limited'));
		await popup.open(word);

		expect(overlay.querySelector('.tm-srt-popup').textContent).toContain('Could not look up the word: rate limited');
	});

	it('closes on Escape and on a press outside', async () => {
		popup.installDismissal();
		await popup.open(word);
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(popup.isOpen).toBe(false);

		await popup.open(word);
		document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
		expect(popup.isOpen).toBe(false);
	});

	it('stops pointer events inside the popup from reaching the page', async () => {
		await popup.open(word);
		const onPage = vi.fn();
		document.body.addEventListener('click', onPage);

		overlay.querySelector('.tm-srt-popup').dispatchEvent(new MouseEvent('click', { bubbles: true }));

		expect(onPage).not.toHaveBeenCalled();
	});
});
