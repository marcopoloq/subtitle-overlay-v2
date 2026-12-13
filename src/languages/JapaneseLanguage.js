import { createTokenizer } from './japanese/tokenizer.js';
import { gmRequest } from '../core/gm.js';
import { Language } from './Language.js';
import { loadJlptWords } from './japanese/jlptWords.js';
import { mapJishoResponse } from './japanese/jisho.js';
import { buildJlptIndex, JAPANESE_LABELS, segmentTokens } from './japanese/japanese.js';

const JISHO_URL = 'https://jisho.org/api/v1/search/words?keyword=';
const RATE_WINDOW_MS = 10_000;
// Jisho allows 10 requests per 10s; two are left free for the user's own lookups.
const PREFETCH_BUDGET = 8;

/**
 * Japanese: kuromoji tokenizing with JLPT labels and ruby, Jisho for the dictionary.
 * The collaborators can be replaced so tests need no dictionary download or network.
 */
export class JapaneseLanguage extends Language {
	constructor({ buildTokenizer = createTokenizer, loadWords = loadJlptWords, request = gmRequest, now = Date.now } = {}) {
		super({ code: 'ja', name: 'JP', labels: JAPANESE_LABELS });

		this.buildTokenizer = buildTokenizer;
		this.loadWords = loadWords;
		this.request = request;
		this.now = now;
		this.tokenizer = null;
		this.jlptIndex = null;
		this.sendTimes = [];
	}

	async load() {
		this.jlptIndex ??= buildJlptIndex(await this.loadWords());
		this.tokenizer ??= await this.buildTokenizer();
	}

	tokenize(text) {
		return segmentTokens(this.tokenizer.tokenize(text), this.jlptIndex);
	}

	async lookup(key) {
		this.sendTimes.push(this.now());
		const response = JSON.parse(await this.request(JISHO_URL + encodeURIComponent(key)));

		return mapJishoResponse(response, key);
	}

	getPrefetchBudget() {
		this.sendTimes = this.sendTimes.filter((time) => time > this.now() - RATE_WINDOW_MS);

		return Math.max(0, PREFETCH_BUDGET - this.sendTimes.length);
	}
}
