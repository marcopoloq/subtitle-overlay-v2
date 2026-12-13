import { createIndexedDbStore } from '../../core/db.js';
import { gmRequest } from '../../core/gm.js';

const JLPT_WORDS_NAME = 'jlptWords.json';
const JLPT_WORDS_URL = `https://cdn.jsdelivr.net/gh/marcopoloq/subtitle-overlay-v2@main/src/languages/japanese/${JLPT_WORDS_NAME}`;

/**
 * Loads the JLPT vocabulary by level ({ N5: "expression|reading\n...", ... }) from the CDN, cached in IndexedDB.
 * A broken cache never blocks loading; it just falls back to the network.
 */
export async function loadJlptWords(request = gmRequest) {
	const store = createIndexedDbStore('dictionary');

	try {
		const cached = await store.get(JLPT_WORDS_NAME);
		if (cached) return cached;
	} catch {
		// IndexedDB unavailable; fetch instead.
	}

	const words = JSON.parse(await request(JLPT_WORDS_URL));

	try {
		await store.put(JLPT_WORDS_NAME, words);
	} catch {
		// Not cached; will be fetched again next time.
	}

	return words;
}
