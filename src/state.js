import { loadFontSize } from './fontSizeStorage.js';

/**
 * Creates the state for one caption slot: its cues (ms) and display settings; the font size is restored from storage.
 */
function makeSlot(slotName) {
	return { cues: [], lastCueIndex: -1, fontSizeVw: loadFontSize(slotName) ?? 2.2, fileName: '' };
}

// Shared mutable state; other modules mutate properties instead of reassigning bindings.
export const state = {
	top: makeSlot('top'),
	bottom: makeSlot('bottom'),
	bottomPercent: 12,
	// Manual timing offset (ms) of a custom top track; positive shows the cues later.
	offsetMs: 0,
	// View flag only (x key): hides the bottom caption while its cues and cursor keep running; not persisted.
	isBottomHidden: false,
};
