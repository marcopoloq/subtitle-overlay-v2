import { createPanel } from '../panel.js';
import { state } from '../state.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteKeptOffset, loadKeepTiming, loadKeptOffset, saveKeepTiming, saveKeptOffset } from '../keepTimingStorage.js';

const TOGGLE_KEY = 'tm-subtitle-overlay-v2:keep-timing:';
const OFFSET_KEY = 'tm-subtitle-overlay-v2:keep-timing-offset:';

beforeEach(() => {
	localStorage.clear();
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe('keepTimingStorage', () => {
	it('round-trips the toggle and the offset per slot', () => {
		saveKeepTiming('top', true);
		saveKeptOffset('top', -1500);

		expect(loadKeepTiming('top')).toBe(true);
		expect(loadKeepTiming('bottom')).toBe(false);
		expect(loadKeptOffset('top')).toBe(-1500);
		expect(loadKeptOffset('bottom')).toBeNull();
	});

	it('removes the keys when switched off or deleted', () => {
		saveKeepTiming('top', true);
		saveKeptOffset('top', 200);
		saveKeepTiming('top', false);
		deleteKeptOffset('top');

		expect(localStorage.getItem(TOGGLE_KEY + 'top')).toBeNull();
		expect(localStorage.getItem(OFFSET_KEY + 'top')).toBeNull();
	});

	it.each(['abc', '', '  ', 'NaN', 'Infinity'])('ignores invalid stored offset %j', (stored) => {
		localStorage.setItem(OFFSET_KEY + 'top', stored);

		expect(loadKeptOffset('top')).toBeNull();
	});

	it('does not throw when storage is unavailable', () => {
		const fail = () => {
			throw new Error('denied');
		};
		vi.stubGlobal('localStorage', { getItem: fail, setItem: fail, removeItem: fail });

		expect(() => saveKeepTiming('top', true)).not.toThrow();
		expect(() => saveKeptOffset('top', 5)).not.toThrow();
		expect(() => deleteKeptOffset('top')).not.toThrow();
		expect(loadKeepTiming('top')).toBe(false);
		expect(loadKeptOffset('top')).toBeNull();
	});
});

describe('state restore', () => {
	it('restores the offset only when the toggle is on', async () => {
		localStorage.setItem(TOGGLE_KEY + 'top', '1');
		localStorage.setItem(OFFSET_KEY + 'top', '700');
		localStorage.setItem(OFFSET_KEY + 'bottom', '900');
		vi.resetModules();
		const { state: fresh } = await import('../state.js');

		expect(fresh.top.keepOffset).toBe(true);
		expect(fresh.top.offsetMs).toBe(700);
		expect(fresh.bottom.keepOffset).toBe(false);
		expect(fresh.bottom.offsetMs).toBe(0);
	});
});

describe('panel Keep timing toggle', () => {
	function makePanel() {
		const source = { getTracks: () => [], getVideoId: () => 'v1', loadCues: vi.fn() };
		const captions = { container: document.createElement('div'), top: document.createElement('div'), bottom: document.createElement('div') };
		const site = { name: 'Site', source, player: { getCaptionFrame: () => null } };

		return createPanel({ site, captions });
	}

	const sectionOf = (panel, title) => [...panel.querySelectorAll('details')].find((details) => details.querySelector('summary').textContent === title);
	const labelOf = (section, start) => [...section.querySelectorAll('label')].find((label) => label.textContent.startsWith(start)).querySelector('input');
	const buttonOf = (section, text) => [...section.querySelectorAll('button')].find((button) => button.textContent === text);

	function setup() {
		const built = makePanel();
		const section = sectionOf(built.panel, 'Top track');
		const offsetInput = labelOf(section, 'Manual timing');
		const toggle = section.querySelector('input[type="checkbox"][title="Keep timing across episodes"]');

		function typeOffset(value) {
			offsetInput.value = String(value);
			offsetInput.dispatchEvent(new Event('change'));
		}

		function tick(checked) {
			toggle.checked = checked;
			toggle.dispatchEvent(new Event('change'));
		}

		return { ...built, section, offsetInput, typeOffset, tick };
	}

	beforeEach(() => {
		state.top.offsetMs = 0;
		state.top.keepOffset = false;
	});

	it('keeps the offset over an episode switch with no track loaded when on', () => {
		const { clearTracks, typeOffset, tick, offsetInput } = setup();
		tick(true);
		typeOffset(1200);

		clearTracks();

		expect(state.top.cues).toEqual([]);
		expect(state.top.offsetMs).toBe(1200);
		expect(offsetInput.value).toBe('1200');
	});

	it('zeroes the offset over an episode switch when off', () => {
		const { clearTracks, typeOffset } = setup();
		typeOffset(1200);

		clearTracks();

		expect(state.top.offsetMs).toBe(0);
	});

	it('saves the toggle and every offset change while on, including Reset and Clear', () => {
		const { section, typeOffset, tick } = setup();
		state.top.offsetMs = 300;
		tick(true);

		expect(localStorage.getItem(TOGGLE_KEY + 'top')).toBe('1');
		expect(localStorage.getItem(OFFSET_KEY + 'top')).toBe('300');

		typeOffset(800);
		expect(localStorage.getItem(OFFSET_KEY + 'top')).toBe('800');

		buttonOf(section, 'Reset timing').click();
		expect(state.top.offsetMs).toBe(0);
		expect(localStorage.getItem(OFFSET_KEY + 'top')).toBe('0');

		typeOffset(400);
		buttonOf(section, 'Clear').click();
		expect(state.top.offsetMs).toBe(0);
		expect(localStorage.getItem(OFFSET_KEY + 'top')).toBe('0');
	});

	it('unticking deletes the saved offset, keeps the memory value and stops saving', () => {
		const { clearTracks, typeOffset, tick } = setup();
		tick(true);
		typeOffset(600);

		tick(false);

		expect(localStorage.getItem(TOGGLE_KEY + 'top')).toBeNull();
		expect(localStorage.getItem(OFFSET_KEY + 'top')).toBeNull();
		expect(state.top.offsetMs).toBe(600);

		typeOffset(700);
		expect(localStorage.getItem(OFFSET_KEY + 'top')).toBeNull();

		clearTracks();
		expect(state.top.offsetMs).toBe(0);
	});
});
