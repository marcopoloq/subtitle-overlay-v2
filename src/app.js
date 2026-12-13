import { addStyles } from './styles.js';
import { getAllLabels } from './languages/registry.js';
import { installHotkeys } from './hotkeys.js';
import { state } from './state.js';
import { $, OVERLAY_ID } from './core/dom.js';
import { createOverlay, placeOverlay, updateOverlay } from './overlay.js';

/**
 * Starts the overlay for a site ({name, player, source}); the source's hook must already be installed.
 *
 * 1. The top track is a local SRT file or a site track; the bottom track is a site track.
 * 2. Polls the player's clock and shows the active cue of each track, top above bottom.
 * 3. Keys (top track only): a/d/w seek to the previous/next/current cue (offset included), s toggles pause. x (bottom track only) hides/shows the bottom caption.
 * 4. The top caption's words are coloured and clickable once the active language module has loaded (None keeps plain text).
 */
export function start(site) {
	function init() {
		addStyles(getAllLabels());
		createOverlay(site);
		installHotkeys(site.player, () => state.top.cues, () => state.offsetMs, {
			getBottomCues: () => state.bottom.cues,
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
