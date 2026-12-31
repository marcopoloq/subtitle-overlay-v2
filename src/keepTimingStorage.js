const TOGGLE_PREFIX = 'tm-subtitle-overlay-v2:keep-timing:';
const OFFSET_PREFIX = 'tm-subtitle-overlay-v2:keep-timing-offset:';

/**
 * Whether "Keep timing" is saved as on for a slot; false when nothing is saved or storage is unavailable.
 */
export function loadKeepTiming(slotName) {
	try {
		return localStorage.getItem(TOGGLE_PREFIX + slotName) === '1';
	} catch {
		return false;
	}
}

export function saveKeepTiming(slotName, isOn) {
	try {
		if (isOn) localStorage.setItem(TOGGLE_PREFIX + slotName, '1');
		else localStorage.removeItem(TOGGLE_PREFIX + slotName);
	} catch {
		// Storage unavailable: the toggle just does not persist.
	}
}

/**
 * The saved timing offset (ms) of a slot; null when nothing valid is saved or storage is unavailable.
 */
export function loadKeptOffset(slotName) {
	try {
		const stored = localStorage.getItem(OFFSET_PREFIX + slotName);
		if (stored === null || stored.trim() === '') return null;

		const value = Number(stored);

		return Number.isFinite(value) ? value : null;
	} catch {
		return null;
	}
}

export function saveKeptOffset(slotName, offsetMs) {
	try {
		localStorage.setItem(OFFSET_PREFIX + slotName, String(offsetMs));
	} catch {
		// Storage unavailable: the offset just does not persist.
	}
}

export function deleteKeptOffset(slotName) {
	try {
		localStorage.removeItem(OFFSET_PREFIX + slotName);
	} catch {
		// Storage unavailable: nothing to delete.
	}
}
