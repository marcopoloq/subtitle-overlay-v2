import { parseTimestamp } from './timestamp.js';

const DEFAULT_TEXT_COLUMN = 9;

/**
 * True when the text is an ASS/SSA script rather than SRT or WebVTT.
 */
export function isAss(text) {
	return /^\s*\[Script Info\]|^Dialogue:/im.test(text);
}

/**
 * Parses the Dialogue lines of an ASS/SSA script into cues (ms); styling and drawing overrides are dropped.
 */
export function parseAss(text) {
	const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
	const formatLine = lines.find((line) => /^Format:.*\bText\b/i.test(line) && /\bStart\b/i.test(line));
	const columns = formatLine ? formatLine.slice(formatLine.indexOf(':') + 1).split(',').map((name) => name.trim().toLowerCase()) : [];
	const startColumn = columns.includes('start') ? columns.indexOf('start') : 1;
	const endColumn = columns.includes('end') ? columns.indexOf('end') : 2;
	const textColumn = columns.includes('text') ? columns.indexOf('text') : DEFAULT_TEXT_COLUMN;
	const result = [];

	for (const line of lines) {
		if (!/^Dialogue:/i.test(line)) continue;

		// The text is the last column and may itself contain commas.
		const fields = line.slice(line.indexOf(':') + 1).trimStart().split(',');
		const start = parseTimestamp(fields[startColumn] ?? '');
		const end = parseTimestamp(fields[endColumn] ?? '');
		const caption = fields
			.slice(textColumn)
			.join(',')
			.replace(/\{[^}]*\}/g, '')
			.replace(/\\[Nn]/g, '\n')
			.replace(/\\h/g, ' ')
			.trim();

		if (start === null || end === null || end < start || !caption) continue;

		result.push({ start, end, text: caption });
	}

	result.sort((a, b) => a.start - b.start);

	return result;
}
