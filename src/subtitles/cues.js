/**
 * Binary search for the last cue that has started by `time` (cues are sorted by start); -1 when none has.
 */
function findLastStartedIndex(cues, time) {
	let low = 0;
	let high = cues.length - 1;
	let found = -1;

	while (low <= high) {
		const mid = Math.floor((low + high) / 2);

		if (cues[mid].start <= time) {
			found = mid;
			low = mid + 1;
		} else {
			high = mid - 1;
		}
	}

	return found;
}

/**
 * Index of the cue shown at `time` (ms); -1 in a gap or outside the track.
 * `offset` (ms) shifts the track later; the cues themselves are never modified, so it cannot accumulate.
 */
export function findCueIndex(cues, time, offset = 0) {
	time -= offset;
	const found = findLastStartedIndex(cues, time);

	for (let i = found; i >= 0; i--) {
		if (cues[i].end > time) return i;

		if (i < found) break;
	}

	return -1;
}

/**
 * The cues worth prefetching: the active cue (or, in a gap, the next one) plus the following `count - 1`.
 */
export function getUpcomingCues(cues, time, count = 4, offset = 0) {
	const active = findCueIndex(cues, time, offset);
	const base = active >= 0 ? active : findLastStartedIndex(cues, time - offset) + 1;

	return cues.slice(base, base + count);
}

/**
 * Start time (ms, offset included) of the 'previous', 'next' or 'current' cue relative to `time`; null when there is none.
 * In a gap, 'previous' is the last cue that has started and 'current' does not exist.
 */
export function findStepTarget(cues, time, step, offset = 0) {
	time -= offset;
	const activeIndex = findCueIndex(cues, time);
	const lastStartedIndex = findLastStartedIndex(cues, time);

	const indexByStep = {
		previous: activeIndex >= 0 ? activeIndex - 1 : lastStartedIndex,
		next: (activeIndex >= 0 ? activeIndex : lastStartedIndex) + 1,
		current: activeIndex,
	};
	const cue = cues[indexByStep[step]];

	return cue ? cue.start + offset : null;
}
