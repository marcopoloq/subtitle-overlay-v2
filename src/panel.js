import { createAutoTrack } from './autoTrack.js';
import { getLanguageOptions } from './languages/registry.js';
import { makeElement } from './core/dom.js';
import { parseSrt } from './subtitles/srtParser.js';
import { state } from './state.js';
import { clampFontSize, saveFontSize } from './fontSizeStorage.js';
import { clearSlot, resetSlotCursor, setSlotCues } from './subtitles/slots.js';
import { fontSizeCss, positionCaptions } from './captions.js';

const PANEL_ID = 'tm-external-srt-panel';
const TOP_IDLE_STATUS = 'Choose an SRT file or a streaming track to begin.';
const BOTTOM_IDLE_STATUS = 'Choose an SRT file or a streaming track to begin.';

function makeButton(text, className = '') {
	const button = makeElement('button', className, text);
	button.type = 'button';
	return button;
}

function makeSection(title) {
	const section = makeElement('details');
	section.appendChild(makeElement('summary', '', title));
	return section;
}

function makeNumberField(labelText, { min, max, step, value }) {
	const label = makeElement('label', '', labelText);
	const input = makeElement('input');
	input.type = 'number';
	input.min = String(min);
	input.max = String(max);
	input.step = String(step);
	input.value = String(value);
	label.appendChild(input);
	return { label, input };
}

function makeOption(value, text) {
	const option = makeElement('option', '', text);
	option.value = value;
	return option;
}

/**
 * Builds a labelled track select; options are rebuilt by `sync` when the source's track list changes (compared by reference).
 */
function makeTrackSelect(labelText, source) {
	const label = makeElement('label', '', labelText);
	const select = makeElement('select');
	let syncedTracks = null;

	label.appendChild(select);

	function sync() {
		const tracks = source.getTracks();
		if (tracks === syncedTracks) return;

		const chosenValue = select.value;
		syncedTracks = tracks;
		select.replaceChildren(makeOption('', tracks.length ? 'Select a track…' : 'No tracks detected yet'));
		tracks.forEach((track, index) => select.appendChild(makeOption(String(index), track.label)));

		if (chosenValue && Number(chosenValue) < tracks.length) select.value = chosenValue;
	}

	sync();

	return { label, select, sync };
}

/**
 * Wires a font size input (1-4 vw) to its slot and caption.
 */
function bindFontInput(input, slot, slotName, caption) {
	input.addEventListener('change', () => {
		const value = Number(input.value);

		if (!Number.isFinite(value)) {
			input.value = String(slot.fontSizeVw);

			return;
		}

		slot.fontSizeVw = clampFontSize(value);
		saveFontSize(slotName, slot.fontSizeVw);
		input.value = String(slot.fontSizeVw);
		caption.style.fontSize = fontSizeCss(slot);
	});
}

/**
 * Loads the chosen track's cues into a slot and reports progress through the status element.
 */
async function loadTrack({ source, siteName, select, slot, caption, status }) {
	const track = source.getTracks()[Number(select.value)];
	if (!track) return;

	status.textContent = `Loading ${track.label}…`;

	try {
		const name = `${siteName}: ${track.label}`;
		setSlotCues(slot, await source.loadCues(track), name);
		status.textContent = slot.cues.length ? `${name} — ${slot.cues.length} cues loaded.` : `No valid subtitle cues found in ${name}.`;
	} catch (error) {
		status.textContent = 'Could not load the track: ' + error.message;
	}

	if (!slot.cues.length) caption.textContent = '';
}

/**
 * Builds the local .srt file picker of a slot; picking a file loads its cues and unselects the track select.
 */
function makeFileTrack({ slot, caption, status, trackSelect }) {
	const label = makeElement('label', '', 'Choose subtitle file (.srt)');
	const input = makeElement('input');
	input.type = 'file';
	input.accept = '.srt,text/plain';
	label.appendChild(input);

	input.addEventListener('change', async () => {
		const file = input.files && input.files[0];
		if (!file) return;

		trackSelect.value = '';

		try {
			setSlotCues(slot, parseSrt(await file.text()), file.name);
			status.textContent = slot.cues.length ? `${file.name} — ${slot.cues.length} cues loaded.` : `No valid subtitle cues found in ${file.name}.`;
		} catch (error) {
			status.textContent = 'Could not read the file: ' + error.message;
		}

		if (!slot.cues.length) caption.textContent = '';
	});

	return { label, input };
}

/**
 * Vertical position is global: it moves both tracks.
 */
function createPositionField(captionsContainer, player) {
	const position = makeNumberField('Vertical position (% from bottom)', { min: 0, max: 50, step: 1, value: state.bottomPercent });

	position.input.addEventListener('change', () => {
		const value = Number(position.input.value);

		if (!Number.isFinite(value)) {
			position.input.value = String(state.bottomPercent);

			return;
		}

		state.bottomPercent = Math.max(0, Math.min(50, value));
		position.input.value = String(state.bottomPercent);
		positionCaptions(captionsContainer, player.getCaptionFrame());
	});

	return position.label;
}

/**
 * Top track section: a local SRT file or a site track, plus the language dropdown, its module's error line and the timing offset.
 */
function createTopSection({ source, siteName, captions, activeLanguage }) {
	const section = makeSection('Top track');

	const track = makeTrackSelect('Or choose a subtitle track', source);
	const status = makeElement('div', 'tm-srt-status', TOP_IDLE_STATUS);
	const file = makeFileTrack({ slot: state.top, caption: captions.top, status, trackSelect: track.select });
	section.appendChild(file.label);
	section.appendChild(track.label);

	const languageLabel = makeElement('label', '', 'Language support');
	const languageSelect = makeElement('select');
	getLanguageOptions().forEach(({ code, name }) => languageSelect.appendChild(makeOption(code, name)));
	languageSelect.value = activeLanguage.code;
	languageSelect.addEventListener('change', () => activeLanguage.select(languageSelect.value));
	languageLabel.appendChild(languageSelect);
	section.appendChild(languageLabel);

	const font = makeNumberField('Font size (vw)', { min: 1, max: 4, step: 0.1, value: state.top.fontSizeVw });
	section.appendChild(font.label);

	const offset = makeNumberField('Manual timing adjustment (ms)', { min: -600000, max: 600000, step: 100, value: state.offsetMs });
	section.appendChild(offset.label);

	const resetButton = makeButton('Reset timing');
	section.appendChild(resetButton);

	const clearButton = makeButton('Clear');
	section.appendChild(clearButton);

	section.appendChild(status);

	const languageError = makeElement('div', 'tm-srt-error');
	section.appendChild(languageError);

	function showLanguageError(session) {
		languageError.textContent = session.errorMessage ? `Could not load the ${session.language.code} dictionary: ${session.errorMessage}. Showing plain text.` : '';
	}

	function setOffset(value) {
		state.offsetMs = value;
		offset.input.value = String(value);
		resetSlotCursor(state.top);
	}

	offset.input.addEventListener('change', () => {
		const value = Number(offset.input.value);

		if (Number.isFinite(value)) setOffset(value);
		else offset.input.value = String(state.offsetMs);
	});
	resetButton.addEventListener('click', () => setOffset(0));

	track.select.addEventListener('change', () => {
		file.input.value = '';
		loadTrack({ source, siteName, select: track.select, slot: state.top, caption: captions.top, status });
	});

	function clear() {
		clearSlot(state.top);
		captions.top.textContent = '';
		file.input.value = '';
		track.select.value = '';
		status.textContent = TOP_IDLE_STATUS;
		setOffset(0);
	}

	const autoTrack = createAutoTrack('top', track.select, source);

	clearButton.addEventListener('click', () => {
		autoTrack.forget();
		clear();
	});
	bindFontInput(font.input, state.top, 'top', captions.top);

	return { section, clear, showLanguageError, syncTracks: track.sync, applyAutoTrack: autoTrack.apply };
}

/**
 * Bottom track section: a local SRT file or a site track.
 */
function createBottomSection({ source, siteName, captions }) {
	const section = makeSection('Bottom track');

	const track = makeTrackSelect('Or choose a subtitle track', source);
	const status = makeElement('div', 'tm-srt-status', BOTTOM_IDLE_STATUS);
	const file = makeFileTrack({ slot: state.bottom, caption: captions.bottom, status, trackSelect: track.select });
	section.appendChild(file.label);
	section.appendChild(track.label);

	const font = makeNumberField('Font size (vw)', { min: 1, max: 4, step: 0.1, value: state.bottom.fontSizeVw });
	section.appendChild(font.label);

	const clearButton = makeButton('Clear');
	section.appendChild(clearButton);

	section.appendChild(status);

	track.select.addEventListener('change', () => {
		file.input.value = '';
		loadTrack({ source, siteName, select: track.select, slot: state.bottom, caption: captions.bottom, status });
	});

	function clear() {
		clearSlot(state.bottom);
		captions.bottom.textContent = '';
		file.input.value = '';
		track.select.value = '';
		status.textContent = BOTTOM_IDLE_STATUS;
	}

	const autoTrack = createAutoTrack('bottom', track.select, source);

	clearButton.addEventListener('click', () => {
		autoTrack.forget();
		clear();
	});
	bindFontInput(font.input, state.bottom, 'bottom', captions.bottom);

	return { section, clear, syncTracks: track.sync, applyAutoTrack: autoTrack.apply };
}

/**
 * Builds the settings panel and its toggle button; `activeLanguage` is the top slot's language state; `clearTracks` empties both slots and their controls;
 * `syncTracks` refreshes the track selects from the source; `applyAutoTracks` re-selects each slot's remembered track.
 */
export function createPanel({ site, captions, activeLanguage }) {
	const panel = makeElement('div', 'tm-srt-panel');
	panel.id = PANEL_ID;

	const hideButton = makeButton('Hide panel', 'tm-srt-hide');
	panel.appendChild(hideButton);
	panel.appendChild(makeElement('strong', '', 'Subtitle overlay'));
	panel.appendChild(createPositionField(captions.container, site.player));

	const options = { source: site.source, siteName: site.name, captions, activeLanguage };
	const top = createTopSection(options);
	const bottom = createBottomSection(options);

	top.section.open = true;
	bottom.section.open = true;
	panel.appendChild(top.section);
	panel.appendChild(bottom.section);

	const toggle = makeButton('Subtitle settings', 'tm-srt-toggle');

	function hidePanel() {
		panel.classList.add('tm-srt-hidden');
		toggle.classList.remove('tm-srt-hidden');
	}

	function showPanel() {
		panel.classList.remove('tm-srt-hidden');
		toggle.classList.add('tm-srt-hidden');
	}

	hideButton.addEventListener('click', hidePanel);
	toggle.addEventListener('click', showPanel);
	hidePanel();

	return {
		panel,
		toggle,
		clearTracks() {
			top.clear();
			bottom.clear();
		},
		showLanguageError: top.showLanguageError,
		syncTracks() {
			top.syncTracks();
			bottom.syncTracks();
		},
		applyAutoTracks() {
			top.applyAutoTrack();
			bottom.applyAutoTrack();
		},
	};
}
