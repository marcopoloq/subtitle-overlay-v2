import { state } from './state.js';
import { $, isolatePointerEvents, makeElement } from './core/dom.js';
import { findCueIndex, getUpcomingCues } from './subtitles/cues.js';

// Segments per language and cue, so a cue is tokenized once per language (rendering and prefetching both ask).
const cueSegments = new WeakMap();

function getSegments(language, cue) {
	if (!cueSegments.has(language)) cueSegments.set(language, new WeakMap());

	const segmentsOfLanguage = cueSegments.get(language);
	if (!segmentsOfLanguage.has(cue)) segmentsOfLanguage.set(cue, language.tokenize(cue.text));

	return segmentsOfLanguage.get(cue);
}

/**
 * Builds the caption content of a cue: label coloured, clickable words with ruby; non-interactive segments stay text.
 */
export function renderSegments(segments) {
	const fragment = document.createDocumentFragment();

	for (const segment of segments) {
		if (!segment.interactive) {
			fragment.appendChild(document.createTextNode(segment.text));
			continue;
		}

		const word = makeElement('span', 'tm-srt-word' + (segment.label ? ` tm-label-${segment.label}` : ''));

		if (segment.reading) {
			const ruby = makeElement('ruby', '', segment.text);
			ruby.appendChild(makeElement('rt', '', segment.reading));
			word.appendChild(ruby);
		} else {
			word.textContent = segment.text;
		}

		word.dataset.lookup = segment.lookup;
		fragment.appendChild(word);
	}

	return fragment;
}

export function fontSizeCss(slot) {
	return `clamp(12px, ${slot.fontSizeVw}vw, 60px)`;
}

/**
 * Centers the captions on the frame element (the video) instead of the viewport.
 * Without a frame it falls back to the viewport. Only touches the style when the frame changed.
 */
export function positionCaptions(container, frameElement) {
	const rect = frameElement?.getBoundingClientRect?.();
	const frame = rect && rect.width > 0 && rect.height > 0 ? rect : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
	const left = frame.left + frame.width * 0.08;
	const right = window.innerWidth - frame.left - frame.width * 0.92;
	const bottom = window.innerHeight - frame.top - frame.height + frame.height * state.bottomPercent / 100;
	const css = { left: `${left}px`, right: `${right}px`, bottom: `${bottom}px` };

	for (const [property, value] of Object.entries(css)) {
		if (container.style[property] !== value) container.style[property] = value;
	}
}

// Layout is read at most this often unless something known to move the video happened.
const POSITION_INTERVAL_MS = 250;
let isPositionDirty = true;
let isTrackingInstalled = false;
let lastPositionAt = -Infinity;
let lastPositionFrame = null;
let lastPositionPercent = null;

function markPositionDirty() {
	isPositionDirty = true;
}

function installPositionTracking() {
	if (isTrackingInstalled) return;
	isTrackingInstalled = true;

	window.addEventListener('resize', markPositionDirty);
	window.addEventListener('scroll', markPositionDirty, { capture: true, passive: true });
	document.addEventListener('fullscreenchange', markPositionDirty);
	document.addEventListener('webkitfullscreenchange', markPositionDirty);
}

/**
 * Called on every playback tick: repositions only when the frame, the vertical setting or the window changed,
 * with a slow time-based check for layout shifts that fire no event.
 */
export function refreshCaptionPosition(container, frameElement, now = performance.now()) {
	const isUnchanged = !isPositionDirty && frameElement === lastPositionFrame && state.bottomPercent === lastPositionPercent && now - lastPositionAt < POSITION_INTERVAL_MS;
	if (isUnchanged) return;

	positionCaptions(container, frameElement);
	isPositionDirty = false;
	lastPositionAt = now;
	lastPositionFrame = frameElement;
	lastPositionPercent = state.bottomPercent;
}

/**
 * Builds the caption container with the top and bottom caption lines; only the top one is interactive:
 * hovering a word opens the popup, clicking pins it.
 */
export function createCaptions(frameElement, popup) {
	const container = makeElement('div', 'tm-srt-captions');
	installPositionTracking();
	positionCaptions(container, frameElement);

	const top = makeElement('div', 'tm-srt-caption tm-srt-caption-top');
	const bottom = makeElement('div', 'tm-srt-caption tm-srt-caption-bottom');

	for (const [slot, caption] of [[state.top, top], [state.bottom, bottom]]) {
		caption.setAttribute('aria-live', 'off');
		caption.style.fontSize = fontSizeCss(slot);
		container.appendChild(caption);
	}

	isolatePointerEvents(top);
	top.addEventListener('mouseover', (event) => {
		const word = event.target.closest('.tm-srt-word');
		if (word) popup.open(word);
	});
	top.addEventListener('mouseout', (event) => {
		const word = event.target.closest('.tm-srt-word');
		if (word && !word.contains(event.relatedTarget)) popup.scheduleClose();
	});
	top.addEventListener('click', (event) => {
		const word = event.target.closest('.tm-srt-word');
		if (word) popup.open(word, true);
	});

	return { container, top, bottom };
}

/**
 * Warms the lookup cache for the words of the active cue and the next three (nearest cue first).
 */
async function prefetchUpcomingLookups({ session, cache }, cues, timeMs, offsetMs) {
	try {
		const keys = [];

		for (const cue of getUpcomingCues(cues, timeMs, 4, offsetMs)) {
			for (const segment of getSegments(session.language, cue)) {
				if (segment.interactive) keys.push(segment.lookup);
			}
		}

		await cache.prefetch(keys);
	} catch (error) {
		console.error('Subtitle overlay: lookup prefetch failed', error);
	}
}

/**
 * Shows the active cue of one slot as plain text; the reserved class keeps a line free (`isReserving`: the other slot has cues).
 * The interactive slot (top) swaps in segments once the language module is loaded and starts loading it otherwise.
 */
function updateSlotCaption(slot, isReserving, caption, timeMs, offsetMs, interactive) {
	caption.classList.toggle('tm-srt-reserved', isReserving);

	if (!slot.cues.length || !Number.isFinite(timeMs)) {
		caption.textContent = '';

		return;
	}

	const index = findCueIndex(slot.cues, timeMs, offsetMs);

	if (index === slot.lastCueIndex) return;

	slot.lastCueIndex = index;
	caption.textContent = index >= 0 ? slot.cues[index].text : '';

	if (!interactive) return;

	interactive.session.ensureLoaded();
	if (!interactive.session.isReady) return;

	if (index >= 0) caption.replaceChildren(renderSegments(getSegments(interactive.session.language, slot.cues[index])));
	prefetchUpcomingLookups(interactive, slot.cues, timeMs, offsetMs);
}

/**
 * Refreshes both captions for the player's current time (ms). `interactive` is {session, cache} for the top slot.
 */
export function updateCaptions(overlay, player, interactive) {
	refreshCaptionPosition($('.tm-srt-captions', overlay), player.getCaptionFrame());
	updateSlotCaption(state.top, state.bottom.cues.length > 0, $('.tm-srt-caption-top', overlay), player.currentTime, state.offsetMs, interactive);
	const bottomCaption = $('.tm-srt-caption-bottom', overlay);
	// Concealed, not removed, so the top caption keeps its position.
	bottomCaption.classList.toggle('tm-srt-concealed', state.isBottomHidden);
	updateSlotCaption(state.bottom, state.top.cues.length > 0, bottomCaption, player.currentTime, 0, null);
}
