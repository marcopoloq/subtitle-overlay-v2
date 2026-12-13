const CONTENT_POS = new Set(['名詞', '動詞', '形容詞', '副詞']);
// Noun/verb sub-types that behave like grammar rather than vocabulary (の, こと, ている, さん, numbers).
const EXCLUDED_POS_DETAIL = new Set(['非自立', '接尾', '数']);
// conjugated_form values whose reading equals the dictionary reading.
const UNINFLECTED_FORMS = new Set(['*', '基本形']);
const UNLISTED_LABEL = 'unlisted';
const SYMBOL_POS = '記号';

/**
 * The label list of the Japanese module: JLPT levels easiest first, then words that are in no list.
 */
export const JAPANESE_LABELS = [
	{ key: 'n5', name: 'JLPT N5', color: '#7ee07e' },
	{ key: 'n4', name: 'JLPT N4', color: '#6ec6ff' },
	{ key: 'n3', name: 'JLPT N3', color: '#ffe066' },
	{ key: 'n2', name: 'JLPT N2', color: '#ffa94d' },
	{ key: 'n1', name: 'JLPT N1', color: '#ff6b6b' },
	{ key: UNLISTED_LABEL, name: 'Not in a JLPT list', color: '#d0a8ff' },
];

/**
 * Whether a kuromoji token is a content word (noun, verb, adjective, adverb) that gets a label.
 */
export function isContentToken(token) {
	return CONTENT_POS.has(token.pos) && !EXCLUDED_POS_DETAIL.has(token.pos_detail_1);
}

/**
 * Dictionary form used for JLPT and Jisho lookups; unknown words have no basic_form ('*'), so the surface is used.
 */
export function getLookupKey(token) {
	return token.basic_form && token.basic_form !== '*' ? token.basic_form : token.surface_form;
}

export function katakanaToHiragana(text) {
	return text.replace(/[ァ-ヶ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60));
}

/**
 * Whether the text contains a kanji (CJK ideograph, extension B+ or the iteration mark 々).
 */
export function containsKanji(text) {
	return /[一-鿿㐀-䶿々\u{20000}-\u{2FA1F}]/u.test(text);
}

/**
 * Hiragana reading of the token's inflected surface (kuromoji reading, not basic_form); '' when no ruby is wanted:
 * no kanji in the surface or an unknown reading ('*').
 */
function getRubyReading(token) {
	if (!containsKanji(token.surface_form) || !token.reading || token.reading === '*') return '';

	return katakanaToHiragana(token.reading);
}

/**
 * Splits "a; b" alternatives, dropping empties.
 */
function splitAlternatives(value) {
	return value.split(';').map((part) => part.trim()).filter(Boolean);
}

/**
 * Indexes the JLPT lists ({ N5: "expr|reading\n...", ... }, easiest level first) by written form and by reading; levels become label keys (n5).
 * Kana-only entries count as both. An entry already indexed at an easier level is kept.
 */
export function buildJlptIndex(wordsByLevel) {
	const forms = new Map();
	const readings = new Map();

	for (const [level, block] of Object.entries(wordsByLevel)) {
		const key = level.toLowerCase();

		for (const line of block.split('\n')) {
			if (!line) continue;

			const [expression, reading] = line.split('|');
			const written = splitAlternatives(expression);
			const read = reading ? splitAlternatives(reading) : written;

			for (const form of written) {
				if (!forms.has(form)) forms.set(form, key);
			}

			for (const kana of read) {
				if (!readings.has(kana)) readings.set(kana, key);
			}
		}
	}

	return { forms, readings };
}

/**
 * JLPT label key of a token: dictionary form first, then its reading when the kanji form is not listed.
 * The reading is only trusted for uninflected tokens, where it equals the dictionary reading.
 */
export function getJlptLabel(token, index) {
	const byForm = index.forms.get(getLookupKey(token));
	if (byForm) return byForm;

	if (UNINFLECTED_FORMS.has(token.conjugated_form) && token.reading && token.reading !== '*') {
		return index.readings.get(katakanaToHiragana(token.reading)) || null;
	}

	return null;
}

/**
 * Turns kuromoji tokens into segments {text, interactive, lookup, label, reading}. Every token except symbols is
 * interactive; content words also carry a label (a JLPT key or 'unlisted'), while particles and other grammar have none.
 * Kanji tokens also carry a hiragana reading for ruby.
 */
export function segmentTokens(tokens, index) {
	return tokens.map((token) => {
		if (token.pos === SYMBOL_POS) {
			return { text: token.surface_form, interactive: false, lookup: '', label: null, reading: '' };
		}

		return {
			text: token.surface_form,
			interactive: true,
			lookup: getLookupKey(token),
			label: isContentToken(token) ? getJlptLabel(token, index) || UNLISTED_LABEL : null,
			reading: getRubyReading(token),
		};
	});
}
