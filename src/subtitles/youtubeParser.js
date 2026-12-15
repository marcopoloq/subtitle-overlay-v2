/**
 * Parses YouTube's json3 timed text ({events: [{tStartMs, dDurationMs, segs: [{utf8}]}]}) into cues {start, end, text} in ms.
 */
export function parseYoutubeJson3(text) {
	let data;

	try {
		data = JSON.parse(text);
	} catch {
		return [];
	}

	return (data.events || [])
		.filter((event) => Array.isArray(event.segs) && Number.isFinite(event.tStartMs))
		.map((event) => ({
			start: event.tStartMs,
			end: event.tStartMs + (event.dDurationMs || 0),
			text: event.segs.map((seg) => seg.utf8 || '').join('').replace(/\s*\n\s*/g, '\n').trim(),
		}))
		.filter((cue) => cue.text && cue.end > cue.start);
}
