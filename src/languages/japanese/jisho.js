/**
 * Maps a Jisho response to the normalized lookup entries [{word, reading, meanings: [{partOfSpeech, glosses}]}].
 * Entries that match the looked-up key come first, since the compact popup shows only the first one.
 */
export function mapJishoResponse(response, key) {
	const data = response && response.data || [];
	const matches = (entry) => entry.japanese.some((form) => form.word === key || form.reading === key);

	return [...data.filter(matches), ...data.filter((entry) => !matches(entry))].map((entry) => {
		const form = entry.japanese[0] || {};

		return {
			word: form.word || form.reading || '',
			reading: form.word ? form.reading || '' : '',
			meanings: (entry.senses || []).map((sense) => ({
				partOfSpeech: (sense.parts_of_speech || []).join(', '),
				glosses: sense.english_definitions || [],
			})),
		};
	});
}
