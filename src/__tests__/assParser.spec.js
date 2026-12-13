import { describe, expect, it } from 'vitest';
import { isAss, parseAss } from '../subtitles/assParser.js';

const script = `[Script Info]
Title: x

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:10.71,0:00:11.90,优酷剧集英语,,0,0,0,,Things should never, ever happen.
Dialogue: 0,0:00:08.92,0:00:10.05,优酷剧集英语,,0,0,0,,{\\an8}Danshen is wrong.\\NReally.
Dialogue: 0,0:00:12.00,0:00:11.00,s,,0,0,0,,backwards
Dialogue: 0,0:00:13.00,0:00:14.00,s,,0,0,0,,`;

describe('parseAss', () => {
	it('parses dialogue lines sorted by start in ms, keeping commas, stripping tags and expanding \\N', () => {
		expect(parseAss(script)).toEqual([
			{ start: 8920, end: 10050, text: 'Danshen is wrong.\nReally.' },
			{ start: 10710, end: 11900, text: 'Things should never, ever happen.' },
		]);
	});

	it('is recognised by isAss', () => {
		expect(isAss(script)).toBe(true);
		expect(isAss('WEBVTT\n\n00:01.000 --> 00:02.000\nx')).toBe(false);
	});
});
