/**
 * Milliseconds from an SRT/WebVTT/ASS timestamp ([h]:mm:ss with a comma or dot and 1-3 fraction digits); null when malformed.
 */
export function parseTimestamp(value) {
	const match = value.trim().match(/^(?:(\d{1,2}):)?(\d{2}):(\d{2})[,.](\d{1,3})$/);
	if (!match) return null;

	const hours = Number(match[1] || 0);
	const minutes = Number(match[2]);
	const seconds = Number(match[3]);
	const millis = Number(match[4].padEnd(3, '0'));

	return (hours * 3600 + minutes * 60 + seconds) * 1000 + millis;
}
