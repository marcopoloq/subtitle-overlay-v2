import { buildJlptIndex, containsKanji, getJlptLabel, getLookupKey, isContentToken, JAPANESE_LABELS, katakanaToHiragana, segmentTokens } from '../languages/japanese/japanese.js';
import { describe, expect, it } from 'vitest';

const token = (overrides) => ({
	surface_form: '',
	basic_form: '*',
	pos: '名詞',
	pos_detail_1: '一般',
	reading: '*',
	conjugated_form: '*',
	...overrides,
});

const index = buildJlptIndex({ N5: '食べる|たべる\n行く|いく; ゆく\nああ', N4: '有る|ある\n食べる|たべる', N1: '遍く|あまねく' });

describe('labels', () => {
	it('lists the JLPT levels easiest first, then unlisted', () => {
		expect(JAPANESE_LABELS.map((label) => label.key)).toEqual(['n5', 'n4', 'n3', 'n2', 'n1', 'unlisted']);
	});
});

describe('isContentToken', () => {
	it.each([
		['名詞', '一般', true],
		['動詞', '自立', true],
		['名詞', '非自立', false],
		['名詞', '数', false],
		['助詞', '格助詞', false],
		['記号', '句点', false],
	])('%s / %s -> %s', (pos, detail, expected) => {
		expect(isContentToken(token({ pos, pos_detail_1: detail }))).toBe(expected);
	});
});

describe('getLookupKey', () => {
	it('uses the dictionary form, else the surface form', () => {
		expect(getLookupKey(token({ surface_form: '食べ', basic_form: '食べる' }))).toBe('食べる');
		expect(getLookupKey(token({ surface_form: 'ググる' }))).toBe('ググる');
	});
});

describe('buildJlptIndex and getJlptLabel', () => {
	it('keeps the easier level and returns label keys', () => {
		expect(getJlptLabel(token({ surface_form: '食べ', basic_form: '食べる', conjugated_form: '連用形' }), index)).toBe('n5');
	});

	it('falls back to the reading only for uninflected tokens', () => {
		const dictionaryForm = token({ surface_form: '在る', basic_form: '在る', reading: 'アル', conjugated_form: '基本形' });
		const inflected = token({ surface_form: '在り', basic_form: '在る', reading: 'アリ', conjugated_form: '連用形' });

		expect(getJlptLabel(dictionaryForm, index)).toBe('n4');
		expect(getJlptLabel(inflected, index)).toBeNull();
	});

	it('indexes alternate readings', () => {
		expect(index.readings.get('ゆく')).toBe('n5');
	});
});

describe('kana and kanji helpers', () => {
	it('converts katakana to hiragana', () => {
		expect(katakanaToHiragana('タベル')).toBe('たべる');
	});

	it('detects kanji', () => {
		expect(containsKanji('食べ')).toBe(true);
		expect(containsKanji('たべ')).toBe(false);
	});
});

describe('segmentTokens', () => {
	const tokens = [
		token({ surface_form: '食べ', basic_form: '食べる', pos: '動詞', pos_detail_1: '自立', reading: 'タベ', conjugated_form: '連用形' }),
		token({ surface_form: 'ます', basic_form: 'ます', pos: '助動詞', pos_detail_1: '*', reading: 'マス' }),
		token({ surface_form: '。', pos: '記号', pos_detail_1: '句点' }),
		token({ surface_form: 'ググる', pos: '動詞', pos_detail_1: '自立', reading: '*' }),
	];
	const segments = segmentTokens(tokens, index);

	it('labels content words and gives kanji words a ruby reading', () => {
		expect(segments[0]).toEqual({ text: '食べ', interactive: true, lookup: '食べる', label: 'n5', reading: 'たべ' });
	});

	it('keeps grammar interactive but unlabelled', () => {
		expect(segments[1]).toMatchObject({ interactive: true, label: null, reading: '' });
	});

	it('makes symbols non-interactive', () => {
		expect(segments[2]).toEqual({ text: '。', interactive: false, lookup: '', label: null, reading: '' });
	});

	it('labels unknown content words as unlisted', () => {
		expect(segments[3].label).toBe('unlisted');
	});
});
