import { detectLanguage } from '../subtitles/language.js';
import { parseSrt } from '../subtitles/srtParser.js';
import { describe, expect, it } from 'vitest';

const assLine = (style, text) => `Dialogue: 0,0:00:08.92,0:00:10.05,${style},,0,0,0,,${text}`;
const detect = (text) => detectLanguage(text, parseSrt(text));
const srt = (text) => `1\n00:00:01,000 --> 00:00:02,000\n${text}\n`;

describe('detectLanguage', () => {
	it('reads the language from the ASS style name', () => {
		expect(detect(assLine('优酷剧集英语', 'Danshen is wrong.'))).toBe('en');
		expect(detect(assLine('优酷剧集日语', 'x'))).toBe('ja');
	});

	it('falls back to the script of the cues', () => {
		expect(detect(srt('Things should never have come to this.'))).toBe('en');
		expect(detect(srt('食べませんでした'))).toBe('ja');
		expect(detect(srt('这不应该发生'))).toBe('zh');
		expect(detect(srt('안녕하세요'))).toBe('ko');
	});

	it('returns an empty string when there is nothing to go on', () => {
		expect(detect(srt('♪'))).toBe('');
	});
});
