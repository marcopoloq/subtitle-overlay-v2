import { JapaneseLanguage } from './JapaneseLanguage.js';
import { NoLanguage } from './NoLanguage.js';

/**
 * Language code to its module class; the dropdown lists them in this order.
 */
const LANGUAGES = { none: NoLanguage, ja: JapaneseLanguage };

const DEFAULT_LANGUAGE = 'ja';
const STORAGE_KEY = 'tm-subtitle-overlay-v2:language';

// One module per code, so switching back to a language does not reload it.
const instances = new Map();

/**
 * The module for the language code (created on first use); throws for an unknown code.
 */
export function getLanguage(code) {
	if (!instances.has(code)) {
		const LanguageModule = LANGUAGES[code];
		if (!LanguageModule) throw new Error(`No language module for "${code}".`);

		instances.set(code, new LanguageModule());
	}

	return instances.get(code);
}

/**
 * The dropdown options [{code, name}].
 */
export function getLanguageOptions() {
	return Object.keys(LANGUAGES).map((code) => ({ code, name: getLanguage(code).name }));
}

/**
 * The labels of every registered language, so label colours exist for whichever language gets selected later.
 */
export function getAllLabels() {
	const labels = Object.keys(LANGUAGES).flatMap((code) => getLanguage(code).labels);

	return [...new Map(labels.map((label) => [label.key, label])).values()];
}

/**
 * The saved language code; the default when nothing valid is saved or storage is unavailable.
 */
export function readLanguageCode() {
	try {
		const code = localStorage.getItem(STORAGE_KEY);

		return code in LANGUAGES ? code : DEFAULT_LANGUAGE;
	} catch {
		return DEFAULT_LANGUAGE;
	}
}

export function saveLanguageCode(code) {
	try {
		localStorage.setItem(STORAGE_KEY, code);
	} catch {
		// Storage unavailable: the choice lasts until reload.
	}
}
