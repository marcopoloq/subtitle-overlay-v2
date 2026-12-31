import { ActiveLanguage } from './languages/ActiveLanguage.js';
import { loadFontSize } from './fontSizeStorage.js';
import { readLanguageCode } from './languages/registry.js';
import { loadKeepTiming, loadKeptOffset } from './keepTimingStorage.js';

/**
 * Creates the state for one caption slot: its cues (ms) and display settings; the font size and language are restored from storage.
 * `offsetMs` is a manual timing offset (positive shows the cues later); it is persisted only while `keepOffset` (Keep timing) is on,
 * and then also restored here.
 */
function makeSlot(name) {
	const keepOffset = loadKeepTiming(name);

	return {
		name,
		cues: [],
		lastCueIndex: -1,
		fontSizeVw: loadFontSize(name) ?? 2.2,
		fileName: '',
		keepOffset,
		offsetMs: keepOffset ? (loadKeptOffset(name) ?? 0) : 0,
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
