const STORAGE_PREFIX = 'tm-subtitle-overlay-v2:auto-track:';

/**
 * Saved track label of a slot ('' when none or when storage is unavailable).
 */
function readLabel(slotName) {
	try {
		return localStorage.getItem(STORAGE_PREFIX + slotName) || '';
	} catch {
		return '';
	}
}

function writeLabel(slotName, label) {
	try {
		localStorage.setItem(STORAGE_PREFIX + slotName, label);
	} catch {
		// Storage unavailable: auto track just stays off.
	}
}

function removeLabel(slotName) {
	try {
		localStorage.removeItem(STORAGE_PREFIX + slotName);
	} catch {
		// Storage unavailable: nothing to forget.
	}
}

/**
 * Remembers the label of the site track chosen in a slot and re-selects the track with that label on a later video.
 * `select` is the slot's track select; programmatic selection goes through its `change` event so the panel loads the cues.
 */
export function createAutoTrack(slotName, select, source) {
	// Video id that a manual pick, a Clear or an auto selection has settled for this slot.
	let settledVideoId = null;
	let isApplying = false;

	select.addEventListener('change', () => {
		if (isApplying) return;

		settledVideoId = source.getVideoId();

		const track = select.value === '' ? null : source.getTracks()[Number(select.value)];
		if (track) writeLabel(slotName, track.label);
	});

	return {
		/**
		 * The slot's Clear button: forgets the saved label and stops auto selection for this video.
		 */
		forget() {
			settledVideoId = source.getVideoId();
			removeLabel(slotName);
		},

		/**
		 * Selects the saved label once per video, as soon as a track with that label exists.
		 */
		apply() {
			const videoId = source.getVideoId();
			if (!videoId || settledVideoId === videoId) return;

			const label = readLabel(slotName);
			if (!label) return;

			const index = source.getTracks().findIndex((track) => track.label === label);
			if (index < 0) return;

			settledVideoId = videoId;
			isApplying = true;

			try {
				select.value = String(index);
				select.dispatchEvent(new Event('change'));
			} finally {
				isApplying = false;
			}
		},
	};
}
