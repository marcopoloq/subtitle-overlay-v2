import { describe, expect, it } from 'vitest';
import { findCueIndex, findStepTarget, getUpcomingCues } from '../subtitles/cues.js';

const cues = [
	{ start: 10000, end: 12000, text: 'a' },
	{ start: 20000, end: 22000, text: 'b' },
	{ start: 30000, end: 32000, text: 'c' },
];

describe('findCueIndex', () => {
	it('finds the cue shown at a time, start inclusive and end exclusive', () => {
		expect(findCueIndex(cues, 10000)).toBe(0);
		expect(findCueIndex(cues, 21999)).toBe(1);
		expect(findCueIndex(cues, 22000)).toBe(-1);
	});

	it('returns -1 before the first cue, in gaps, after the last cue and for no cues', () => {
		expect(findCueIndex(cues, 5000)).toBe(-1);
		expect(findCueIndex(cues, 15000)).toBe(-1);
		expect(findCueIndex(cues, 40000)).toBe(-1);
		expect(findCueIndex([], 1000)).toBe(-1);
	});

	it('finds a long cue that overlaps a later short one', () => {
		const overlapping = [{ start: 0, end: 10000, text: 'long' }, { start: 2000, end: 3000, text: 'short' }];

		expect(findCueIndex(overlapping, 5000)).toBe(0);
	});
});

describe('findStepTarget', () => {
	it('steps from the active cue', () => {
		expect(findStepTarget(cues, 21000, 'previous')).toBe(10000);
		expect(findStepTarget(cues, 21000, 'next')).toBe(30000);
		expect(findStepTarget(cues, 21000, 'current')).toBe(20000);
	});

	it('steps from the last started cue in a gap, where there is no current cue', () => {
		expect(findStepTarget(cues, 15000, 'previous')).toBe(10000);
		expect(findStepTarget(cues, 15000, 'next')).toBe(20000);
		expect(findStepTarget(cues, 15000, 'current')).toBeNull();
	});

	it('returns null at the ends of the track', () => {
		expect(findStepTarget(cues, 31000, 'next')).toBeNull();
		expect(findStepTarget(cues, 11000, 'previous')).toBeNull();
		expect(findStepTarget(cues, 5000, 'previous')).toBeNull();
		expect(findStepTarget(cues, 5000, 'next')).toBe(10000);
	});
});

describe('offset', () => {
	it('shifts the shown cue later without modifying the cues', () => {
		expect(findCueIndex(cues, 10000, 500)).toBe(-1);
		expect(findCueIndex(cues, 10500, 500)).toBe(0);
		expect(findCueIndex(cues, 12499, 500)).toBe(0);
		expect(findCueIndex(cues, 12500, 500)).toBe(-1);
		expect(cues[0].start).toBe(10000);
	});

	it('returns step targets that include the offset', () => {
		expect(findStepTarget(cues, 20500, 'current', 500)).toBe(20500);
		expect(findStepTarget(cues, 20500, 'next', 500)).toBe(30500);
		expect(findStepTarget(cues, 20500, 'previous', -500)).toBe(9500);
	});
});

describe('getUpcomingCues', () => {
	it('starts at the active cue, or at the next one in a gap', () => {
		expect(getUpcomingCues(cues, 20500, 2).map((cue) => cue.text)).toEqual(['b', 'c']);
		expect(getUpcomingCues(cues, 15000, 2).map((cue) => cue.text)).toEqual(['b', 'c']);
		expect(getUpcomingCues(cues, 0, 1).map((cue) => cue.text)).toEqual(['a']);
	});

	it('follows the offset', () => {
		expect(getUpcomingCues(cues, 10200, 1, 500).map((cue) => cue.text)).toEqual(['a']);
		expect(getUpcomingCues(cues, 30200, 5, 500).map((cue) => cue.text)).toEqual(['c']);
	});
});
