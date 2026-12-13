import { findStepTarget } from './subtitles/cues.js';

// Netflix can land a few ms before the requested time, which would show the previous cue.
const SEEK_NUDGE_MS = 30;
const TARGET_ARRIVED_MS = 250;
const TARGET_MAX_AGE_MS = 1000;

/**
 * Key to action name. Only these keys are handled, a/d/w/s while a top track is loaded and x while a bottom track is loaded; no remapping.
 */
export const HOTKEYS = {
	a: 'previousCue',
	d: 'nextCue',
	w: 'restartCue',
	s: 'togglePause',
	x: 'toggleBottom',
};

const STEP_BY_ACTION = { previousCue: 'previous', nextCue: 'next', restartCue: 'current' };

function isTypingTarget(target) {
	return target instanceof Element && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !== null;
}

/**
 * Builds the keydown handler: the actions run against the Player API, with `getCues` giving the top track's cues
 * and `getOffset` its timing offset (ms), which seek targets include.
 * `getBottomCues` gates the x action and `toggleBottom` runs it.
 */
export function createHotkeyHandler(player, getCues, getOffset = () => 0, { getBottomCues = () => [], toggleBottom = () => {} } = {}) {
	// The last jump, so quick taps step from it while the async seek has not moved the clock yet.
	let lastJump = null;

	function getReferenceTime() {
		if (lastJump) {
			const isArrived = Math.abs(player.currentTime - lastJump.target) < TARGET_ARRIVED_MS;
			const isExpired = Date.now() - lastJump.at > TARGET_MAX_AGE_MS;

			if (!isArrived && !isExpired) return lastJump.target;
		}

		lastJump = null;

		return player.currentTime;
	}

	const actions = {
		toggleBottom,
		togglePause() {
			if (player.isPaused) player.play();
			else player.pause();
		},
		stepToCue(action) {
			const target = findStepTarget(getCues(), getReferenceTime(), STEP_BY_ACTION[action], getOffset());
			if (target === null) return;

			if (player.seek(target + SEEK_NUDGE_MS)) lastJump = { target, at: Date.now() };
		},
	};

	return function handleKeydown(event) {
		const action = HOTKEYS[event.key.toLowerCase()];

		if (!action || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
		const cuesForAction = action === 'toggleBottom' ? getBottomCues() : getCues();
		if (!cuesForAction.length) return;
		if (!Number.isFinite(player.currentTime)) return;

		// The sites bind some of these keys themselves.
		event.preventDefault();
		event.stopImmediatePropagation();

		if (event.repeat) return;

		if (action in STEP_BY_ACTION) actions.stepToCue(action);
		else actions[action]();
	};
}

/**
 * Listens in the capture phase so the keys win over the site's own hotkeys.
 */
export function installHotkeys(player, getCues, getOffset, bottom) {
	window.addEventListener('keydown', createHotkeyHandler(player, getCues, getOffset, bottom), true);
}
