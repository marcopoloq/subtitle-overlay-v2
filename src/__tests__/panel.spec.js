import { clearSlot } from '../subtitles/slots.js';
import { createPanel } from '../panel.js';
import { state } from '../state.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SRT = '1\n00:00:01,000 --> 00:00:02,000\nHello\n\n2\n00:00:03,000 --> 00:00:04,000\nWorld\n';

function makeFile(content, name) {
	return { name, text: () => Promise.resolve(content) };
}

function makePanel() {
	const source = { getTracks: () => [{ label: 'English', url: 'u', lang: 'en' }], getVideoId: () => 'v1', loadCues: vi.fn() };
	const captions = { container: document.createElement('div'), top: document.createElement('div'), bottom: document.createElement('div') };
	const site = { name: 'Site', source, player: { getCaptionFrame: () => null } };
	const built = createPanel({ site, captions });

	return { ...built, captions, source };
}

function sectionOf(panel, title) {
	return [...panel.querySelectorAll('details')].find((details) => details.querySelector('summary').textContent === title);
}

function pickFile(section, file) {
	const input = section.querySelector('input[type=file]');
	Object.defineProperty(input, 'files', { value: [file], configurable: true });
	input.dispatchEvent(new Event('change'));

	return input;
}

const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('panel local file pickers', () => {
	beforeEach(() => {
		clearSlot(state.top);
		clearSlot(state.bottom);
	});

	it('loads a local file into the bottom slot and reports the status', async () => {
		const { panel } = makePanel();
		const bottom = sectionOf(panel, 'Bottom track');

		pickFile(bottom, makeFile(SRT, 'b.srt'));
		await flush();

		expect(state.bottom.cues).toHaveLength(2);
		expect(state.top.cues).toHaveLength(0);
		expect(bottom.querySelector('.tm-srt-status').textContent).toBe('b.srt — 2 cues loaded.');
	});

	it('reports a file without cues and clears the bottom caption', async () => {
		const { panel, captions } = makePanel();
		const bottom = sectionOf(panel, 'Bottom track');
		captions.bottom.textContent = 'old';

		pickFile(bottom, makeFile('nonsense', 'bad.srt'));
		await flush();

		expect(bottom.querySelector('.tm-srt-status').textContent).toBe('No valid subtitle cues found in bad.srt.');
		expect(captions.bottom.textContent).toBe('');
	});

	it('still loads a local file into the top slot', async () => {
		const { panel } = makePanel();
		const top = sectionOf(panel, 'Top track');

		pickFile(top, makeFile(SRT, 't.srt'));
		await flush();

		expect(state.top.cues).toHaveLength(2);
		expect(state.bottom.cues).toHaveLength(0);
		expect(top.querySelector('.tm-srt-status').textContent).toBe('t.srt — 2 cues loaded.');
	});

	it.each(['Top track', 'Bottom track'])('picking a track clears the file input in %s', async (title) => {
		const { panel, source } = makePanel();
		source.loadCues.mockResolvedValue([]);
		const section = sectionOf(panel, title);
		const input = pickFile(section, makeFile(SRT, 'x.srt'));
		await flush();
		const value = vi.spyOn(input, 'value', 'set');

		const select = section.querySelector('select');
		select.value = '0';
		select.dispatchEvent(new Event('change'));

		expect(value).toHaveBeenCalledWith('');
	});

	it.each(['Top track', 'Bottom track'])('Clear resets the file input and slot in %s', async (title) => {
		const { panel } = makePanel();
		const section = sectionOf(panel, title);
		const input = pickFile(section, makeFile(SRT, 'x.srt'));
		await flush();
		const value = vi.spyOn(input, 'value', 'set');

		[...section.querySelectorAll('button')].find((button) => button.textContent === 'Clear').click();

		expect(value).toHaveBeenCalledWith('');
		expect(state.top.cues).toHaveLength(0);
		expect(state.bottom.cues).toHaveLength(0);
	});
});

describe('identical slot sections', () => {
	const buttonOf = (section, text) => [...section.querySelectorAll('button')].find((button) => button.textContent === text);
	const offsetInputOf = (section) => [...section.querySelectorAll('label')].find((label) => label.textContent.startsWith('Manual timing')).querySelector('input');

	beforeEach(() => {
		localStorage.clear();
		state.top.offsetMs = 0;
		state.bottom.offsetMs = 0;
	});

	it('gives both sections the same controls', () => {
		const { panel } = makePanel();
		const labels = (title) => [...sectionOf(panel, title).querySelectorAll('label, button')].map((element) => element.firstChild.textContent);

		expect(labels('Bottom track')).toEqual(labels('Top track'));
	});

	it('switches the bottom slot language without touching the top slot', () => {
		const { panel } = makePanel();
		const bottom = sectionOf(panel, 'Bottom track');
		const select = [...bottom.querySelectorAll('select')].find((element) => element.querySelector('option[value="none"]'));
		const topCode = state.top.activeLanguage.code;
		expect(select.value).toBe('none');

		select.value = 'ja';
		select.dispatchEvent(new Event('change'));

		expect(state.bottom.activeLanguage.code).toBe('ja');
		expect(state.top.activeLanguage.code).toBe(topCode);
		expect(localStorage.getItem('tm-subtitle-overlay-v2:language:bottom')).toBe('ja');
		state.bottom.activeLanguage.select('none');
	});

	it('shows a slot\'s dictionary error line only in that section', () => {
		const { panel } = makePanel();
		const session = state.bottom.activeLanguage.current.session;
		session.setStatus('error', 'offline');

		expect(sectionOf(panel, 'Bottom track').querySelector('.tm-srt-error').textContent).toContain('offline');
		expect(sectionOf(panel, 'Top track').querySelector('.tm-srt-error').textContent).toBe('');
	});

	it('sets and resets the bottom timing offset on its own slot', () => {
		const { panel } = makePanel();
		const bottom = sectionOf(panel, 'Bottom track');
		const input = offsetInputOf(bottom);
		state.bottom.lastCueIndex = 3;

		input.value = '1500';
		input.dispatchEvent(new Event('change'));

		expect(state.bottom.offsetMs).toBe(1500);
		expect(state.top.offsetMs).toBe(0);
		expect(state.bottom.lastCueIndex).toBe(-1);

		buttonOf(bottom, 'Reset timing').click();

		expect(state.bottom.offsetMs).toBe(0);
		expect(input.value).toBe('0');
	});

	it('Clear resets only that slot\'s offset', () => {
		const { panel } = makePanel();
		state.top.offsetMs = 200;
		state.bottom.offsetMs = 300;

		buttonOf(sectionOf(panel, 'Bottom track'), 'Clear').click();

		expect(state.bottom.offsetMs).toBe(0);
		expect(state.top.offsetMs).toBe(200);
	});
});

describe('panel cue list section', () => {
	it('adds an expanded Cue list section and exposes its tick update', () => {
		const { panel, updateCueList } = makePanel();
		const section = sectionOf(panel, 'Cue list');

		expect(section).toBeDefined();
		expect(section.open).toBe(true);
		expect(updateCueList).toBeTypeOf('function');
	});
});
