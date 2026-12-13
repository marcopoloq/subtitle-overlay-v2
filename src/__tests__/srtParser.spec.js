import { parseSrt } from '../subtitles/srtParser.js';
import { describe, expect, it } from 'vitest';

describe('parseSrt', () => {
	it('parses SRT blocks with comma timestamps into milliseconds', () => {
		expect(parseSrt('1\n00:00:01,500 --> 00:00:03,000\nHello\n\n2\n00:01:00,000 --> 00:01:02,250\nWorld')).toEqual([
			{ start: 1500, end: 3000, text: 'Hello' },
			{ start: 60000, end: 62250, text: 'World' },
		]);
	});

	it('parses WebVTT with dot timestamps, optional hours and a header block', () => {
		expect(parseSrt('WEBVTT\n\n00:01.000 --> 00:02.500\nShort form\n\n01:00:00.000 --> 01:00:01.000\nWith hours')).toEqual([
			{ start: 1000, end: 2500, text: 'Short form' },
			{ start: 3600000, end: 3601000, text: 'With hours' },
		]);
	});

	it('handles BOM and CRLF line endings and keeps multi-line text', () => {
		expect(parseSrt('\uFEFF1\r\n00:00:01,000 --> 00:00:02,000\r\nLine one\r\nLine two\r\n')).toEqual([{ start: 1000, end: 2000, text: 'Line one\nLine two' }]);
	});

	it('strips tags and decodes entities', () => {
		expect(parseSrt('00:00:01,000 --> 00:00:02,000\n<i>Tom &amp; Jerry</i> &lt;3&lrm;')[0].text).toBe('Tom & Jerry <3');
	});

	it('skips blocks without a valid time line, with end before start, or without text', () => {
		const cues = parseSrt([
			'just text',
			'00:00:05,000 --> 00:00:04,000\nbackwards',
			'00:00:06,000 --> 00:00:07,000\n<i></i>',
			'00:00:08,000 --> 00:00:09,000\nkept',
		].join('\n\n'));

		expect(cues).toEqual([{ start: 8000, end: 9000, text: 'kept' }]);
	});

	it('sorts cues by start time', () => {
		const cues = parseSrt('00:00:10,000 --> 00:00:11,000\nlate\n\n00:00:01,000 --> 00:00:02,000\nearly');

		expect(cues.map((cue) => cue.text)).toEqual(['early', 'late']);
	});

	it('returns no cues for empty or unrelated text', () => {
		expect(parseSrt('')).toEqual([]);
		expect(parseSrt('not a subtitle file')).toEqual([]);
	});
});
