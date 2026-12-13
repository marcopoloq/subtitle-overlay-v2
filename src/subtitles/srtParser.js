import { parseTimestamp } from './timestamp.js';

function cleanSubtitleText(text) {
	return text
		.replace(/<[^>]*>/g, '')
		.replace(/&[lr]rm;|[\u200E\u200F]/gi, '')
		.replace(/&nbsp;/gi, '\u00A0')
		.replace(/&amp;/gi, '&')
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;|&apos;/gi, "'");
}

/**
 * Parses SRT or WebVTT text into cues {start, end, text} in milliseconds, sorted by start.
 * Local .srt files and the WebVTT of Netflix and Viki share this format.
 */
export function parseSrt(text) {
	const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
	const blocks = normalized.trim().split(/\n\s*\n/);
	const result = [];

	for (const block of blocks) {
		const lines = block.split('\n');
		const timeLineIndex = lines.findIndex((line) => line.includes('-->'));

		if (timeLineIndex < 0) continue;

		const match = lines[timeLineIndex].match(/((?:\d{1,2}:)?\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{2}:\d{2}[,.]\d{1,3})/);

		if (!match) continue;

		const start = parseTimestamp(match[1]);
		const end = parseTimestamp(match[2]);
		const caption = cleanSubtitleText(lines.slice(timeLineIndex + 1).join('\n').trim());

		if (start === null || end === null || end < start || !caption) continue;

		result.push({ start, end, text: caption });
	}

	result.sort((a, b) => a.start - b.start);

	return result;
}
