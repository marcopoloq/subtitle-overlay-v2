import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHotkeyHandler, HOTKEYS } from '../hotkeys.js';

/**
 * Stands in for a site's Player: the hotkeys only touch this API.
 */
class FakePlayer {
	constructor() {
		this.currentTime = 0;
		this.isPaused = false;
		this.seek = vi.fn(() => true);
		this.play = vi.fn();
		this.pause = vi.fn();
	}
}

let player;
let cues;
let handleKeydown;
let fakeNow = 1_000_000;

const press = (key, init = {}, target = document.body) => {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
	Object.defineProperty(event, 'target', { value: target });
	vi.spyOn(event, 'stopImmediatePropagation');
	handleKeydown(event);

	return event;
};

const lastSeek = () => player.seek.mock.calls.at(-1)[0];

beforeEach(() => {
	vi.useFakeTimers();
	// Moves forward every test so the jump remembered by an earlier test has expired.
	fakeNow += 10_000;
	vi.setSystemTime(fakeNow);

	player = new FakePlayer();
	cues = [
		{ start: 10000, end: 12000, text: 'a' },
		{ start: 20000, end: 22000, text: 'b' },
		{ start: 30000, end: 32000, text: 'c' },
	];
	handleKeydown = createHotkeyHandler(player, () => cues);
});

afterEach(() => {
	vi.useRealTimers();
});

describe('hotkey map', () => {
	it('declares exactly the five keys', () => {
		expect(HOTKEYS).toEqual({ a: 'previousCue', d: 'nextCue', w: 'restartCue', s: 'togglePause', x: 'toggleBottom' });
	});
});

describe('hotkeys', () => {
	it('d seeks to the start of the next cue, nudged so the cue is shown', () => {
		player.currentTime = 21000;
		const event = press('d');

		expect(lastSeek()).toBe(30030);
		expect(event.defaultPrevented).toBe(true);
		expect(event.stopImmediatePropagation).toHaveBeenCalled();
	});

	it('a seeks to the previous cue and w to the current cue', () => {
		player.currentTime = 21000;
		press('a');
		expect(lastSeek()).toBe(10030);

		vi.advanceTimersByTime(2000);
		press('w');
		expect(lastSeek()).toBe(20030);
	});

	it('does nothing at the ends of the track and in a gap for w', () => {
		player.currentTime = 31000;
		press('d');
		player.currentTime = 11000;
		press('a');
		player.currentTime = 15000;
		press('w');

		expect(player.seek).not.toHaveBeenCalled();
	});

	it('steps from the last shown cue in a gap', () => {
		player.currentTime = 15000;
		press('a');
		expect(lastSeek()).toBe(10030);

		vi.advanceTimersByTime(2000);
		press('d');
		expect(lastSeek()).toBe(20030);
	});

	it('steps from the remembered target on rapid taps', () => {
		player.currentTime = 1000;
		press('d');
		press('d');
		press('d');

		expect(player.seek.mock.calls.map(([ms]) => ms)).toEqual([10030, 20030, 30030]);
	});

	it('drops the remembered target after a second so a manual scrub wins', () => {
		player.currentTime = 1000;
		press('d');
		vi.advanceTimersByTime(1500);
		player.currentTime = 25000;
		press('d');

		expect(lastSeek()).toBe(30030);
	});

	it('drops the remembered target once the clock arrived there', () => {
		player.currentTime = 1000;
		press('d');
		player.currentTime = 10500;
		press('d');

		expect(lastSeek()).toBe(20030);
	});

	it('does not remember a jump the player refused', () => {
		player.currentTime = 1000;
		player.seek.mockReturnValueOnce(false);
		press('d');
		press('d');

		expect(player.seek.mock.calls.map(([ms]) => ms)).toEqual([10030, 10030]);
	});

	it('s toggles pause based on the player state', () => {
		press('s');
		expect(player.pause).toHaveBeenCalledTimes(1);

		player.isPaused = true;
		press('s');
		expect(player.play).toHaveBeenCalledTimes(1);
	});

	it('handles upper-case keys', () => {
		player.currentTime = 1000;
		press('D');

		expect(lastSeek()).toBe(10030);
	});

	it('ignores held keys but still blocks the site', () => {
		player.currentTime = 1000;
		const event = press('d', { repeat: true });

		expect(player.seek).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(true);
	});

	it('passes every key through when no top track is loaded', () => {
		cues = [];
		const event = press('s');

		expect(event.defaultPrevented).toBe(false);
		expect(event.stopImmediatePropagation).not.toHaveBeenCalled();
		expect(player.pause).not.toHaveBeenCalled();
	});

	it('passes other keys through', () => {
		const event = press('x');

		expect(event.defaultPrevented).toBe(false);
	});

	it('passes keys through while the player has no usable clock', () => {
		player.currentTime = NaN;

		expect(press('s').defaultPrevented).toBe(false);
	});

	it('ignores typing in inputs and modifier combinations', () => {
		player.currentTime = 1000;
		const input = document.createElement('input');
		document.body.append(input);

		expect(press('d', {}, input).defaultPrevented).toBe(false);
		expect(press('d', { ctrlKey: true }).defaultPrevented).toBe(false);
		expect(press('d', { metaKey: true }).defaultPrevented).toBe(false);
		expect(player.seek).not.toHaveBeenCalled();

		input.remove();
	});

	it.each([
		['', true],
		['true', true],
		['plaintext-only', true],
		['false', false],
	])('contenteditable="%s" ignores the key: %s', (value, isIgnored) => {
		const element = document.createElement('div');
		element.setAttribute('contenteditable', value);
		document.body.append(element);

		expect(press('s', {}, element).defaultPrevented).toBe(!isIgnored);

		element.remove();
	});
});

describe('timing offset', () => {
	it('includes the offset in the seek target', () => {
		handleKeydown = createHotkeyHandler(player, () => cues, () => 500);
		player.currentTime = 20600;
		press('d');

		expect(lastSeek()).toBe(30500 + 30);
	});
});

describe('toggle bottom track (x)', () => {
	let bottomCues;
	let toggleBottom;

	beforeEach(() => {
		bottomCues = [{ start: 10000, end: 12000, text: 'dog' }];
		toggleBottom = vi.fn();
		handleKeydown = createHotkeyHandler(player, () => cues, () => 0, { getBottomCues: () => bottomCues, toggleBottom });
	});

	it('maps x to toggleBottom', () => {
		expect(HOTKEYS.x).toBe('toggleBottom');
	});

	it('toggles and captures the key with a top track', () => {
		const event = press('x');

		expect(toggleBottom).toHaveBeenCalledTimes(1);
		expect(event.defaultPrevented).toBe(true);
		expect(event.stopImmediatePropagation).toHaveBeenCalled();
	});

	it('toggles without a top track while a/d/w/s still do nothing', () => {
		cues = [];

		press('x');
		const other = press('s');

		expect(toggleBottom).toHaveBeenCalledTimes(1);
		expect(player.pause).not.toHaveBeenCalled();
		expect(other.defaultPrevented).toBe(false);
	});

	it('is not captured without bottom cues', () => {
		bottomCues = [];
		const event = press('x');

		expect(toggleBottom).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(false);
		expect(event.stopImmediatePropagation).not.toHaveBeenCalled();
	});

	it('is ignored with modifiers, in typing targets and without a clock', () => {
		press('x', { ctrlKey: true });
		press('x', { metaKey: true });
		press('x', { altKey: true });
		press('x', {}, document.createElement('input'));
		player.currentTime = NaN;
		press('x');

		expect(toggleBottom).not.toHaveBeenCalled();
	});

	it('captures a held key but toggles once', () => {
		press('x');
		const repeat = press('x', { repeat: true });

		expect(toggleBottom).toHaveBeenCalledTimes(1);
		expect(repeat.defaultPrevented).toBe(true);
	});
});

describe('bottom track cue hotkeys (Shift+a/d/w)', () => {
	let bottomCues;

	beforeEach(() => {
		bottomCues = [
			{ start: 100000, end: 102000, text: 'x' },
			{ start: 200000, end: 202000, text: 'y' },
			{ start: 300000, end: 302000, text: 'z' },
		];
		handleKeydown = createHotkeyHandler(player, () => cues, () => 0, { getBottomCues: () => bottomCues, getBottomOffset: () => 500 });
	});

	it('seeks bottom cues with the bottom offset included', () => {
		player.currentTime = 200600;
		const event = press('D', { shiftKey: true });
		expect(lastSeek()).toBe(300500 + 30);
		expect(event.defaultPrevented).toBe(true);
		expect(event.stopImmediatePropagation).toHaveBeenCalled();

		vi.advanceTimersByTime(2000);
		player.currentTime = 200600;
		press('A', { shiftKey: true });
		expect(lastSeek()).toBe(100500 + 30);

		vi.advanceTimersByTime(2000);
		press('W', { shiftKey: true });
		expect(lastSeek()).toBe(200500 + 30);
	});

	it('does not fire the top map while Shift is held, Shift+S included', () => {
		player.currentTime = 1000;
		cues = [{ start: 10000, end: 12000, text: 'a' }];
		bottomCues = [];

		for (const key of ['A', 'D', 'W', 'S', 'X']) {
			expect(press(key, { shiftKey: true }).defaultPrevented).toBe(false);
		}
		expect(player.seek).not.toHaveBeenCalled();
		expect(player.pause).not.toHaveBeenCalled();
	});

	it('Shift+S does nothing even with bottom cues', () => {
		player.currentTime = 1000;

		expect(press('S', { shiftKey: true }).defaultPrevented).toBe(false);
		expect(player.pause).not.toHaveBeenCalled();
	});

	it('works with no top cues', () => {
		cues = [];
		player.currentTime = 1000;
		press('D', { shiftKey: true });

		expect(lastSeek()).toBe(100500 + 30);
	});

	it('falls through without bottom cues', () => {
		bottomCues = [];
		player.currentTime = 1000;
		const event = press('D', { shiftKey: true });

		expect(player.seek).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(false);
		expect(event.stopImmediatePropagation).not.toHaveBeenCalled();
	});

	it('still fires the top map for Caps Lock upper-case keys', () => {
		player.currentTime = 1000;
		press('D', { shiftKey: false });

		expect(lastSeek()).toBe(10030);
	});

	it('keeps jump state separate from the top map', () => {
		player.currentTime = 1000;
		press('d');
		press('D', { shiftKey: true });

		expect(player.seek.mock.calls.map(([ms]) => ms)).toEqual([10030, 100500 + 30]);
	});
});
