import { addStyles } from './styles.js';
import { getAllLabels } from './languages/registry.js';
import { installHotkeys } from './hotkeys.js';
import { state } from './state.js';
import { $, OVERLAY_ID } from './core/dom.js';
import { createOverlay, placeOverlay, updateOverlay } from './overlay.js';

/**
 * Starts the overlay for a site ({name, player, source}); the source's hook must already be installed.
 *
 * 1. The top and bottom tracks are identical: a local SRT file or a site track, each with its own language, timing offset and font size.
 * 2. Polls the player's clock and shows the active cue of each track, top above bottom.
 * 3. Keys (top track only): a/d/w seek to the previous/next/current cue (offset included), s toggles pause.
 *    With a bottom track, Shift+a/d/w do the same on its cues (its offset included) and x hides/shows the bottom caption.
 * 4. Both captions' words are coloured and clickable once their slot's language module has loaded (None keeps plain text).
 */
export function start(site) {
	function init() {
		addStyles(getAllLabels());
		createOverlay(site);
		installHotkeys(site.player, () => state.top.cues, () => state.top.offsetMs, {
			getBottomCues: () => state.bottom.cues,
			getBottomOffset: () => state.bottom.offsetMs,
			toggleBottom: () => {
				state.isBottomHidden = !state.isBottomHidden;
			},
		});

		document.addEventListener('fullscreenchange', placeOverlay);
		document.addEventListener('webkitfullscreenchange', placeOverlay);

		// Sites can rebuild parts of their player DOM during navigation.
		const observer = new MutationObserver(() => {
			if (!$('#' + OVERLAY_ID)) createOverlay(site);
			placeOverlay();
		});
		observer.observe(document.documentElement, { childList: true, subtree: true });

		// Poll the playback clock, including when paused or seeking.
		window.setInterval(() => updateOverlay(site), 80);
		updateOverlay(site);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
}
