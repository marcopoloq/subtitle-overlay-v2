/**
 * Puts parsed cues into a caption slot (the overlay function every site and local file goes through).
 */
export function setSlotCues(slot, cues, name) {
	slot.cues = cues;
	slot.fileName = cues.length ? name : '';
	slot.lastCueIndex = -1;
}

/**
 * Empties a slot's cues and file name.
 */
export function clearSlot(slot) {
	setSlotCues(slot, [], '');
}

/**
 * Forces the next cue lookup of a slot to recompute its active cue.
 */
export function resetSlotCursor(slot) {
	slot.lastCueIndex = -1;
}
