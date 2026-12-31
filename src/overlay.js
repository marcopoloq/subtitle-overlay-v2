import { createPanel } from './panel.js';
import { Popup } from './popup/Popup.js';
import { resetSlotCursor } from './subtitles/slots.js';
import { state } from './state.js';
import { $, makeElement, OVERLAY_ID } from './core/dom.js';
import { createCaptions, updateCaptions } from './captions.js';

// Set by createOverlay(); the panel controls it keeps in sync with the source.
let panelControls = null;
// Set once: the slots' active languages outlive an overlay rebuild, so their session wiring must not repeat.
let areSessionsWired = false;
const slots = [state.top, state.bottom];
let lastVideoId = '';
let lastFrame = null;

export function createOverlay(site) {
	if ($('#' + OVERLAY_ID)) return $('#' + OVERLAY_ID);

	const overlay = makeElement('overlay');
	overlay.id = OVERLAY_ID;

	// A loaded module re-renders the slot's current cue as segments on the next tick.
	if (!areSessionsWired) {
		areSessionsWired = true;
		slots.forEach((slot) => slot.activeLanguage.onSessionChange(() => resetSlotCursor(slot)));
	}

	const popup = new Popup({ overlay, player: site.player });
	popup.installDismissal();

	const captions = createCaptions(site.player.getCaptionFrame(), popup);
	const { panel, toggle, ...controls } = createPanel({ site, captions });

	panelControls = controls;
	slots.forEach((slot) => {
		slot.activeLanguage.onSwitch(() => {
			// A pinned popup belongs to the previous language's words; closing it resumes playback like any close.
			popup.closeFor(slot);
			resetSlotCursor(slot);
		});
	});

	overlay.appendChild(captions.container);
	overlay.appendChild(panel);
	overlay.appendChild(toggle);

	document.body.appendChild(overlay);

	return overlay;
}

/**
 * Moves the overlay into the fullscreen element when needed so it stays visible.
 */
export function placeOverlay() {
	const overlay = $('#' + OVERLAY_ID);
	if (!overlay) return;

	const target = document.fullscreenElement || document.body;

	if (overlay.parentElement !== target) target.appendChild(overlay);
}

/**
 * One playback tick: refreshes the track selects, clears the tracks on an episode switch and updates the captions and the cue list.
 */
export function updateOverlay(site) {
	const overlay = $('#' + OVERLAY_ID);
	if (!overlay) return;

	const frame = site.player.getCaptionFrame();

	if (frame !== lastFrame) {
		lastFrame = frame;
		slots.forEach(resetSlotCursor);
	}

	placeOverlay();
	panelControls.syncTracks();

	// An episode switch must not keep showing the previous episode's cues.
	const videoId = site.source.getVideoId();
	if (lastVideoId && lastVideoId !== videoId) panelControls.clearTracks();
	lastVideoId = videoId;
	panelControls.applyAutoTracks();

	updateCaptions(overlay, site.player);
	panelControls.updateCueList();
}
