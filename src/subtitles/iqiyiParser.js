/**
 * True when the text is an iQiyi subtitle file: <dia> entries with millisecond <st>/<et> times.
 */
export function isIqiyiXml(text) {
	return /<dia>\s*<st>/.test(text);
}

/**
 * Parses iQiyi's XML subtitles into cues (ms); the style/position elements are dropped.
 */
export function parseIqiyiXml(text) {
	const result = [];

	for (const [, entry] of text.matchAll(/<dia>([\s\S]*?)<\/dia>/g)) {
		const start = Number(/<st>\s*(\d+)\s*<\/st>/.exec(entry)?.[1]);
		const end = Number(/<et>\s*(\d+)\s*<\/et>/.exec(entry)?.[1]);
		const raw = /<sub>([\s\S]*?)<\/sub>/.exec(entry)?.[1] ?? '';
		const caption = raw
			.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
			.replace(/<[^>]*>/g, '')
			.replace(/&lt;/gi, '<')
			.replace(/&gt;/gi, '>')
			.replace(/&quot;/gi, '"')
			.replace(/&#39;|&apos;/gi, "'")
			.replace(/&amp;/gi, '&')
			.trim();

		if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || !caption) continue;

		result.push({ start, end, text: caption });
	}

	result.sort((a, b) => a.start - b.start);

	return result;
}
