import { Language } from './Language.js';

/**
 * The "no language support" module: cues stay plain text, nothing is tokenized or looked up and nothing is loaded.
 */
export class NoLanguage extends Language {
	constructor() {
		super({ code: 'none', name: 'None', labels: [] });
	}

	async load() {}

	tokenize(text) {
		return [{ text, interactive: false, lookup: '', label: null, reading: '' }];
	}

	async lookup() {
		return [];
	}
}
