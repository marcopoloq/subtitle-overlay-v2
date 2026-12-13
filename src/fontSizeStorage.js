const STORAGE_PREFIX = 'tm-subtitle-overlay-v2:font-size:';

export const MIN_FONT_SIZE_VW = 1;
export const MAX_FONT_SIZE_VW = 4;

export function clampFontSize(value) {
	return Math.max(MIN_FONT_SIZE_VW, Math.min(MAX_FONT_SIZE_VW, value));
}

/**
 * The saved font size (vw) of a slot, clamped to 1-4; null when nothing valid is saved or storage is unavailable.
 */
export function loadFontSize(slotName) {
	try {
		const stored = localStorage.getItem(STORAGE_PREFIX + slotName);
		if (stored === null || stored.trim() === '') return null;

		const value = Number(stored);

		return Number.isFinite(value) ? clampFontSize(value) : null;
	} catch {
		return null;
	}
}

export function saveFontSize(slotName, fontSizeVw) {
	try {
		localStorage.setItem(STORAGE_PREFIX + slotName, String(fontSizeVw));
	} catch {
		// Storage unavailable: the size just does not persist.
	}
}
