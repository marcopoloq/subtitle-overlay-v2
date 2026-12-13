import { createAutoTrack } from '../autoTrack.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Stands in for a site's SubtitleSource: auto track only reads the video id and the tracks.
 */
class FakeSource {
	constructor() {
		this.videoId = '';
		this.tracks = [];
	}

	getVideoId() {
		return this.videoId;
	}

	getTracks() {
		return this.tracks;
	}

	setVideo(videoId, labels) {
		this.videoId = videoId;
		this.tracks = labels.map((label) => ({ label, url: `${videoId}/${label}`, lang: '' }));
	}
}

function makeSlot(slotName, source) {
	const select = document.createElement('select');
	const autoTrack = createAutoTrack(slotName, select, source);
	const changed = vi.fn();

	select.addEventListener('change', changed);

	const refresh = () => {
		select.replaceChildren(new Option('Select', ''));
		source.tracks.forEach((track, index) => select.appendChild(new Option(track.label, String(index))));
	};

	const pick = (label) => {
		select.value = String(source.tracks.findIndex((track) => track.label === label));
		select.dispatchEvent(new Event('change'));
	};

	refresh();

	return { select, autoTrack, changed, refresh, pick };
}

let source;

beforeEach(() => {
	localStorage.clear();
	source = new FakeSource();
});

describe('createAutoTrack', () => {
	it('saves the label on a manual pick and applies it on the next video', () => {
		source.setVideo('ep1', ['English', 'Japanese']);
		const slot = makeSlot('top', source);
		slot.pick('Japanese');

		source.setVideo('ep2', ['English', 'Japanese']);
		slot.refresh();
		slot.changed.mockClear();
		slot.autoTrack.apply();

		expect(slot.select.value).toBe('1');
		expect(slot.changed).toHaveBeenCalledTimes(1);
	});

	it('applies after a reload with fresh module state', () => {
		source.setVideo('ep1', ['English', 'Japanese']);
		makeSlot('top', source).pick('English');

		const reloaded = makeSlot('top', source);
		reloaded.autoTrack.apply();

		expect(reloaded.select.value).toBe('0');
	});

	it('leaves the slot alone without a match and still matches once the track arrives', () => {
		source.setVideo('ep1', ['English']);
		makeSlot('top', source).pick('English');

		source.setVideo('ep2', ['Japanese']);
		const slot = makeSlot('top', source);
		slot.autoTrack.apply();
		expect(slot.select.value).toBe('');

		source.setVideo('ep2', ['Japanese', 'English']);
		slot.refresh();
		slot.autoTrack.apply();
		expect(slot.select.value).toBe('1');
	});

	it('does not apply while there is no video id', () => {
		source.setVideo('ep1', ['English']);
		makeSlot('top', source).pick('English');

		const slot = makeSlot('top', source);
		source.videoId = '';
		slot.autoTrack.apply();

		expect(slot.select.value).toBe('');
	});

	it('applies once per video and stops after a manual pick', () => {
		source.setVideo('ep1', ['English', 'Japanese']);
		makeSlot('top', source).pick('English');

		const slot = makeSlot('top', source);
		slot.autoTrack.apply();
		slot.changed.mockClear();
		slot.autoTrack.apply();
		expect(slot.changed).not.toHaveBeenCalled();

		source.setVideo('ep2', ['English', 'Japanese']);
		slot.refresh();
		slot.pick('Japanese');
		slot.select.value = '';
		slot.autoTrack.apply();
		expect(slot.select.value).toBe('');
	});

	it('Clear forgets the label', () => {
		source.setVideo('ep1', ['English']);
		const slot = makeSlot('top', source);
		slot.pick('English');
		slot.autoTrack.forget();

		source.setVideo('ep2', ['English']);
		const next = makeSlot('top', source);
		next.autoTrack.apply();

		expect(next.select.value).toBe('');
	});

	it('keeps the label when the select is only emptied programmatically', () => {
		source.setVideo('ep1', ['English']);
		const slot = makeSlot('top', source);
		slot.pick('English');
		slot.select.value = '';

		source.setVideo('ep2', ['English']);
		slot.refresh();
		slot.autoTrack.apply();

		expect(slot.select.value).toBe('0');
	});

	it('keeps slots independent', () => {
		source.setVideo('ep1', ['English', 'Japanese']);
		makeSlot('top', source).pick('English');
		makeSlot('bottom', source).pick('Japanese');

		source.setVideo('ep2', ['Japanese']);
		const top = makeSlot('top', source);
		const bottom = makeSlot('bottom', source);
		top.autoTrack.apply();
		bottom.autoTrack.apply();

		expect(top.select.value).toBe('');
		expect(bottom.select.value).toBe('0');
	});

	it('does not throw when storage is unavailable', () => {
		const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
			throw new Error('denied');
		});
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new Error('denied');
		});
		vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
			throw new Error('denied');
		});

		source.setVideo('ep1', ['English']);
		const slot = makeSlot('top', source);

		expect(() => {
			slot.pick('English');
			slot.autoTrack.apply();
			slot.autoTrack.forget();
		}).not.toThrow();

		spy.mockRestore();
		vi.restoreAllMocks();
	});
});
