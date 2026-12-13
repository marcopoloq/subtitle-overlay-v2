import { createIndexedDbStore } from '../../core/db.js';
import { gmRequest } from '../../core/gm.js';
import { TokenizerBuilder } from '@patdx/kuromoji';

const DICTIONARY_URL = 'https://cdn.jsdelivr.net/npm/@aiktb/kuromoji@1.0.2/dict/';

/**
 * kuromoji loader hook: asks for "*.dat.gz", we serve the uncompressed file from the CDN, cached in IndexedDB.
 * A broken cache never blocks loading; it just falls back to the network.
 */
async function loadArrayBuffer(path) {
	const store = createIndexedDbStore('dictionary');
	const name = path.replace(/\.gz$/, '');

	try {
		const cached = await store.get(name);
		if (cached) return cached;
	} catch {
		// IndexedDB unavailable; fetch instead.
	}

	const buffer = await gmRequest(DICTIONARY_URL + name, 'arraybuffer');

	try {
		await store.put(name, buffer);
	} catch {
		// Not cached; will be fetched again next time.
	}

	return buffer;
}

/**
 * Builds a kuromoji tokenizer from the CDN dictionary (cached in IndexedDB).
 */
export function createTokenizer() {
	return new TokenizerBuilder({ loader: { loadArrayBuffer } }).build();
}
