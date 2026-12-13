import { ActiveLanguage } from './languages/ActiveLanguage.js';
import { createPanel } from './panel.js';
import { Popup } from './popup/Popup.js';
import { readLanguageCode } from './languages/registry.js';
import { resetSlotCursor } from './subtitles/slots.js';
import { state } from './state.js';
import { $, makeElement, OVERLAY_ID } from './core/dom.js';
import { createCaptions, updateCaptions } from './captions.js';

// Set by createOverlay(); the panel controls it keeps in sync with the source.
let panelControls = null;
// The top slot's active language (session and lookup cache follow it), set by createOverlay().
let activeLanguage = null;
let lastVideoId = '';
let lastFrame = null;

export function createOverlay(site) {
	if ($('#' + OVERLAY_ID)) return $('#' + OVERLAY_ID);

	const overlay = makeElement('overlay');
	overlay.id = OVERLAY_ID;

	// Kept across an overlay rebuild, so each module and its cache load once.
	if (!activeLanguage) {
		activeLanguage = new ActiveLanguage(readLanguageCode());
		// A loaded module re-renders the current cue as segments on the next tick.
		activeLanguage.onSessionChange(() => resetSlotCursor(state.top));
	}

	const popup = new Popup({ overlay, player: site.player, cache: activeLanguage.current.cache });
	popup.installDismissal();

	const captions = createCaptions(site.player.getCaptionFrame(), popup);
	const { panel, toggle, ...controls } = createPanel({ site, captions, activeLanguage });

	panelControls = controls;
	activeLanguage.onSessionChange((session) => controls.showLanguageError(session));
	activeLanguage.onSwitch(({ session, cache }) => {
		// A pinned popup belongs to the previous language's words; closing it resumes playback like any close.
		popup.close();
		popup.cache = cache;
		resetSlotCursor(state.top);
		controls.showLanguageError(session);
	});
	controls.showLanguageError(activeLanguage.current.session);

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
 * One playback tick: refreshes the track selects, clears the tracks on an episode switch and updates the captions.
 */
export function updateOverlay(site) {
	const overlay = $('#' + OVERLAY_ID);
	if (!overlay) return;

	const frame = site.player.getCaptionFrame();

	if (frame !== lastFrame) {
		lastFrame = frame;
		resetSlotCursor(state.top);
		resetSlotCursor(state.bottom);
	}

	placeOverlay();
	panelControls.syncTracks();

	// An episode switch must not keep showing the previous episode's cues.
	const videoId = site.source.getVideoId();
	if (lastVideoId && lastVideoId !== videoId) panelControls.clearTracks();
	lastVideoId = videoId;
	panelControls.applyAutoTracks();

	updateCaptions(overlay, site.player, activeLanguage.current);
}
