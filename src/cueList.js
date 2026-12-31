import { findCueIndex } from './subtitles/cues.js';
import { getSegments } from './captions.js';
import { makeElement } from './core/dom.js';
import { SEEK_NUDGE_MS } from './hotkeys.js';
import { state } from './state.js';

// After a manual scroll the list stays put this long before it follows the active cue again.
const FOLLOW_RESUME_MS = 4000;
const ACTIVE_CLASS = 'tm-srt-cue-active';
const SLOT_NAMES = ['top', 'bottom'];

/**
 * Builds the row content of a cue: label coloured text, with no ruby and no lookup wiring (the rows are inert).
 */
function renderRowSegments(segments) {
	const fragment = document.createDocumentFragment();

	for (const segment of segments) {
		if (segment.interactive && segment.label) fragment.appendChild(makeElement('span', `tm-label-${segment.label}`, segment.text));
		else fragment.appendChild(document.createTextNode(segment.text));
	}

	return fragment;
}

/**
 * Builds the "Cue list" section: every cue of one slot (Top by default) as a button that seeks the video to it.
 * Returns `{ section, update }`; `update` is the per-tick hook and does nothing while the section is collapsed or the panel hidden.
 */
export function createCueListSection({ player }) {
	const section = makeElement('details');
	section.appendChild(makeElement('summary', '', 'Cue list'));

	let slot = state.top;
	let builtCues = null;
	let rows = [];
	let activeIndex = -1;
	let needsScroll = false;
	let pausedUntil = 0;
	const cueOfRow = new WeakMap();
	const languageOfRow = new WeakMap();
	const visibleRows = new Set();
	let observer = null;

	const switcher = makeElement('div', 'tm-srt-cue-switch');
	const switchButtons = SLOT_NAMES.map((name) => {
		const button = makeElement('button', '', `${name[0].toUpperCase()}${name.slice(1)}`);
		button.type = 'button';
		button.addEventListener('click', () => selectSlot(state[name]));
		switcher.appendChild(button);

		return button;
	});
	const list = makeElement('div', 'tm-srt-cue-list');
	section.append(switcher, list);

	/**
	 * Shows a row as segments of the slot's active language once its module is loaded (starting the load otherwise), else as plain text.
	 */
	function renderRow(row) {
		const cue = cueOfRow.get(row);
		const { session } = slot.activeLanguage.current;

		session.ensureLoaded();

		if (!session.isReady) {
			if (languageOfRow.has(row)) {
				row.textContent = cue.text;
				languageOfRow.delete(row);
			}

			return;
		}

		if (languageOfRow.get(row) === session.language) return;

		row.replaceChildren(renderRowSegments(getSegments(session.language, cue)));
		languageOfRow.set(row, session.language);
	}

	function onIntersection(entries) {
		for (const { target, isIntersecting } of entries) {
			if (!isIntersecting) {
				visibleRows.delete(target);
				continue;
			}

			visibleRows.add(target);
			renderRow(target);
		}
	}

	/**
	 * Created on the first build, so a panel whose list is never opened needs no observer.
	 */
	function getObserver() {
		observer ??= new IntersectionObserver(onIntersection, { root: list });

		return observer;
	}

	function isActive() {
		return section.open && !section.closest('.tm-srt-hidden');
	}

	function rebuild() {
		observer?.disconnect();
		visibleRows.clear();
		builtCues = slot.cues;
		activeIndex = -1;
		needsScroll = true;

		rows = slot.cues.map((cue) => {
			const row = makeElement('button', 'tm-srt-cue', cue.text);
			row.type = 'button';
			cueOfRow.set(row, cue);

			return row;
		});

		if (!rows.length) {
			list.replaceChildren(makeElement('div', 'tm-srt-cue-empty', 'No subtitle loaded.'));

			return;
		}

		list.replaceChildren(...rows);
		const rowObserver = getObserver();
		rows.forEach((row) => rowObserver.observe(row));
	}

	function selectSlot(nextSlot) {
		slot = nextSlot;
		pausedUntil = 0;
		switchButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(state[SLOT_NAMES[index]] === slot)));
		builtCues = null;
		update();
	}

	function refreshLanguage() {
		visibleRows.forEach(renderRow);
	}

	function scrollToActive() {
		const row = rows[activeIndex];
		const rowTop = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
		list.scrollTop = rowTop - (list.clientHeight - row.offsetHeight) / 2;
		needsScroll = false;
	}

	function update() {
		if (!isActive()) return;

		if (slot.cues !== builtCues) rebuild();

		const time = player.currentTime;
		const index = rows.length && Number.isFinite(time) ? findCueIndex(slot.cues, time, slot.offsetMs) : -1;

		if (index !== activeIndex) {
			rows[activeIndex]?.classList.remove(ACTIVE_CLASS);
			rows[index]?.classList.add(ACTIVE_CLASS);
			activeIndex = index;
			needsScroll = true;
		}

		if (needsScroll && activeIndex >= 0 && Date.now() >= pausedUntil) scrollToActive();
	}

	list.addEventListener('click', (event) => {
		const cue = cueOfRow.get(event.target.closest('button'));
		if (cue) player.seek(cue.start + slot.offsetMs + SEEK_NUDGE_MS);
	});

	// Manual scrolling: wheel, touch, scrollbar drag, and the keys (Page Up/Down, arrows, Home, End, Tab) while a row has focus.
	for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
		list.addEventListener(type, () => {
			pausedUntil = Date.now() + FOLLOW_RESUME_MS;
			needsScroll = true;
		});
	}

	section.addEventListener('toggle', update);

	for (const { activeLanguage } of [state.top, state.bottom]) {
		activeLanguage.onSessionChange(refreshLanguage);
		activeLanguage.onSwitch(refreshLanguage);
	}

	selectSlot(state.top);

	return { section, update };
}
