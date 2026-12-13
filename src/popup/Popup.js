import { isolatePointerEvents, makeElement } from '../core/dom.js';
import { renderCompactEntry, renderFullEntries } from './popupRender.js';

const POPUP_CLASS = 'tm-srt-popup';
const WORD_CLASS = 'tm-srt-word';
const POPUP_GAP_PX = 8;
const CLOSE_DELAY_MS = 150;

/**
 * The dictionary popup of a word (one shared instance; the slot that owns the open word supplies the cache). Hovering opens a compact popup; clicking pins a large one with the full entries
 * that stays until dismissed. The first open pauses the player (and closing resumes it if it was playing);
 * other words just swap the content.
 */
export class Popup {
	constructor({ overlay, player }) {
		this.overlay = overlay;
		this.player = player;
		this.element = null;
		this.word = null;
		this.slot = null;
		this.pinned = false;
		this.wasPlaying = false;
		this.lookupId = 0;
		this.closeTimer = null;
	}

	get isOpen() {
		return this.element !== null;
	}

	/**
	 * Closes the popup shortly after the pointer leaves a word or the popup, so it can cross the gap between them.
	 */
	scheduleClose() {
		this.cancelScheduledClose();
		if (this.pinned) return;

		this.closeTimer = setTimeout(() => this.close(), CLOSE_DELAY_MS);
	}

	cancelScheduledClose() {
		clearTimeout(this.closeTimer);
		this.closeTimer = null;
	}

	/**
	 * Closes the popup and, unless keepPaused is set, resumes playback only if it was playing before the first open.
	 */
	close(keepPaused = false) {
		this.cancelScheduledClose();
		if (!this.element) return;

		this.element.remove();
		this.element = null;
		this.word = null;
		this.slot = null;
		this.pinned = false;
		this.lookupId++;

		const wasPlaying = this.wasPlaying;
		this.wasPlaying = false;

		if (wasPlaying && !keepPaused) this.player.play();
	}

	/**
	 * Closes the popup only when `slot` owns the open word (a language switch on the other slot leaves it alone).
	 */
	closeFor(slot) {
		if (this.slot === slot) this.close();
	}

	/**
	 * Opens the popup for a word of `slot`; the lookup uses that slot's active language cache.
	 */
	open(wordElement, slot, pinned = false) {
		this.cancelScheduledClose();
		if (this.pinned && !pinned) return Promise.resolve();

		if (this.word === wordElement && this.pinned === pinned) {
			// Clicking the word whose pinned popup is open toggles it closed and leaves the video paused.
			if (pinned) this.close(true);

			return Promise.resolve();
		}

		this.word = wordElement;
		this.slot = slot;
		this.pinned = pinned;

		if (!this.element) this.createElement();

		return this.fill(wordElement, slot.activeLanguage.current.cache, pinned);
	}

	createElement() {
		this.wasPlaying = !this.player.isPaused;
		this.player.pause();

		this.element = makeElement('div', POPUP_CLASS);
		isolatePointerEvents(this.element);
		this.element.addEventListener('mouseenter', () => this.cancelScheduledClose());
		this.element.addEventListener('mouseleave', () => this.scheduleClose());
		this.overlay.appendChild(this.element);
	}

	async fill(wordElement, cache, pinned) {
		const popup = this.element;
		const key = wordElement.dataset.lookup;
		const lookupId = ++this.lookupId;

		popup.classList.toggle('tm-srt-popup-large', pinned);
		popup.replaceChildren(makeElement('div', 'tm-srt-popup-title', key), makeElement('div', 'tm-srt-popup-body', 'Looking up…'));
		this.position(wordElement);

		let content;

		try {
			const entries = await cache.get(key);
			content = pinned ? renderFullEntries(key, entries) : renderCompactEntry(key, entries);
		} catch (error) {
			content = makeElement('div', 'tm-srt-popup-body', 'Could not look up the word: ' + error.message);
		}

		// A newer hover or a dismissal superseded this lookup.
		if (lookupId !== this.lookupId) return;

		popup.replaceChildren(content);
		this.position(wordElement);
	}

	/**
	 * Places the popup above the word (below it when there is no room), clamped inside the overlay.
	 */
	position(wordElement) {
		const overlayRect = this.overlay.getBoundingClientRect();
		const wordRect = wordElement.getBoundingClientRect();
		const popupRect = this.element.getBoundingClientRect();

		const left = wordRect.left + wordRect.width / 2 - popupRect.width / 2 - overlayRect.left;
		const maxLeft = Math.max(0, overlayRect.width - popupRect.width);
		this.element.style.left = `${Math.max(0, Math.min(left, maxLeft))}px`;

		const above = wordRect.top - overlayRect.top - popupRect.height - POPUP_GAP_PX;
		const top = above >= 0 ? above : wordRect.bottom - overlayRect.top + POPUP_GAP_PX;
		this.element.style.top = `${top}px`;
	}

	/**
	 * Dismissal: Escape, or a pointer press outside both the popup and the words.
	 */
	installDismissal() {
		document.addEventListener('keydown', (event) => {
			if (event.key === 'Escape' && this.isOpen) this.close();
		}, true);

		document.addEventListener('pointerdown', (event) => {
			if (this.isOpen && !event.target.closest(`.${POPUP_CLASS}, .${WORD_CLASS}`)) this.close();
		}, true);
	}
}
