import { ActiveLanguage } from './languages/ActiveLanguage.js';
import { loadFontSize } from './fontSizeStorage.js';
import { readLanguageCode } from './languages/registry.js';

/**
 * Creates the state for one caption slot: its cues (ms) and display settings; the font size and language are restored from storage.
 * `offsetMs` is a manual timing offset (positive shows the cues later), not persisted.
 */
function makeSlot(name) {
	return {
		name,
		cues: [],
		lastCueIndex: -1,
		fontSizeVw: loadFontSize(name) ?? 2.2,
		fileName: '',
		offsetMs: 0,
		activeLanguage: new ActiveLanguage(name, readLanguageCode(name)),
	};
}

// Shared mutable state; other modules mutate properties instead of reassigning bindings.
export const state = {
	top: makeSlot('top'),
	bottom: makeSlot('bottom'),
	bottomPercent: 12,
	// View flag only (x key): hides the bottom caption while its cues and cursor keep running; not persisted.
	isBottomHidden: false,
};
