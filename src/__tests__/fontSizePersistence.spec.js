import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadFontSize, saveFontSize } from '../fontSizeStorage.js';

const KEY = 'tm-subtitle-overlay-v2:font-size:';

beforeEach(() => {
	localStorage.clear();
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe('fontSizeStorage', () => {
	it('saves one key per slot and loads it back', () => {
		saveFontSize('top', 3);
		saveFontSize('bottom', 1.5);

		expect(localStorage.getItem(KEY + 'top')).toBe('3');
		expect(loadFontSize('top')).toBe(3);
		expect(loadFontSize('bottom')).toBe(1.5);
	});

	it('clamps a stored value to 1-4', () => {
		localStorage.setItem(KEY + 'top', '9');
		localStorage.setItem(KEY + 'bottom', '0.2');

		expect(loadFontSize('top')).toBe(4);
		expect(loadFontSize('bottom')).toBe(1);
	});

	it.each(['abc', '', '  ', 'NaN', 'Infinity'])('ignores invalid stored value %j', (stored) => {
		localStorage.setItem(KEY + 'top', stored);

		expect(loadFontSize('top')).toBeNull();
	});

	it('returns null when nothing is saved', () => {
		expect(loadFontSize('top')).toBeNull();
	});

	it('does not throw when storage is unavailable', () => {
		const broken = {
			getItem: () => {
				throw new Error('denied');
			},
			setItem: () => {
				throw new Error('denied');
			},
		};
		vi.stubGlobal('localStorage', broken);

		expect(() => saveFontSize('top', 3)).not.toThrow();
		expect(loadFontSize('top')).toBeNull();
	});
});

describe('state restore', () => {
	it('restores both slots on load and falls back to 2.2', async () => {
		localStorage.setItem(KEY + 'top', '3.5');
		vi.resetModules();
		const { state } = await import('../state.js');

		expect(state.top.fontSizeVw).toBe(3.5);
		expect(state.bottom.fontSizeVw).toBe(2.2);
	});
});
