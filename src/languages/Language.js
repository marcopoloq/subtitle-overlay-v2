/**
 * Base language module: everything specific to one language sits behind this class (tokenizing, labels, dictionary lookup).
 * The core only uses this API. `name` is the dropdown text. `labels` is the ordered [{key, name, color}] list that segments refer to.
 */
export class Language {
	constructor({ code, name, labels }) {
		this.code = code;
		this.name = name;
		this.labels = labels;
	}

	/**
	 * Loads what tokenizing needs (dictionary, word lists); resolves when `tokenize` can be used and rejects on failure.
	 * Called again after a failure, so it must not keep a failed attempt.
	 */
	async load() {
		throw new Error(`${this.constructor.name} must implement load()`);
	}

	/**
	 * Splits a cue's text into segments {text, interactive, lookup, label, reading}; only valid after `load()` resolved.
	 */
	tokenize() {
		throw new Error(`${this.constructor.name} must implement tokenize()`);
	}

	/**
	 * Dictionary entries for a segment's lookup key, normalized to [{word, reading, meanings: [{partOfSpeech, glosses}]}].
	 */
	async lookup() {
		throw new Error(`${this.constructor.name} must implement lookup()`);
	}

	/**
	 * How many lookups may be sent right now without hurting the user's own lookups; unlimited unless a service is rate limited.
	 */
	getPrefetchBudget() {
		return Infinity;
	}
}
