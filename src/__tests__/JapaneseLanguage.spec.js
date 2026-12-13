import { JapaneseLanguage } from '../languages/JapaneseLanguage.js';
import { mapJishoResponse } from '../languages/japanese/jisho.js';
import { describe, expect, it, vi } from 'vitest';

const jishoResponse = {
	data: [
		{ japanese: [{ word: '食べ物', reading: 'たべもの' }], senses: [{ parts_of_speech: ['Noun'], english_definitions: ['food'] }] },
		{
			japanese: [{ word: '食べる', reading: 'たべる' }, { word: '喰べる', reading: 'たべる' }],
			senses: [{ parts_of_speech: ['Ichidan verb', 'Transitive verb'], english_definitions: ['to eat', 'to consume'] }, { english_definitions: ['to live on'] }],
		},
		{ japanese: [{ reading: 'ぐぐる' }], senses: [{ parts_of_speech: [], english_definitions: ['to google'] }] },
	],
};

describe('mapJishoResponse', () => {
	it('normalizes entries and puts the exact match first', () => {
		const entries = mapJishoResponse(jishoResponse, '食べる');

		expect(entries[0]).toEqual({
			word: '食べる',
			reading: 'たべる',
			meanings: [
				{ partOfSpeech: 'Ichidan verb, Transitive verb', glosses: ['to eat', 'to consume'] },
				{ partOfSpeech: '', glosses: ['to live on'] },
			],
		});
		expect(entries.map((entry) => entry.word)).toEqual(['食べる', '食べ物', 'ぐぐる']);
	});

	it('uses the reading as the word for kana-only entries', () => {
		expect(mapJishoResponse(jishoResponse, 'x')[2]).toMatchObject({ word: 'ぐぐる', reading: '' });
	});

	it('maps an empty or missing response to no entries', () => {
		expect(mapJishoResponse({ data: [] }, 'x')).toEqual([]);
		expect(mapJishoResponse(null, 'x')).toEqual([]);
	});
});

describe('JapaneseLanguage', () => {
	const loadWords = vi.fn(async () => ({ N5: '食べる|たべる' }));
	const fakeTokenizer = { tokenize: () => [{ surface_form: '食べ', basic_form: '食べる', pos: '動詞', pos_detail_1: '自立', reading: 'タベ', conjugated_form: '連用形' }] };

	it('tokenizes into segments after load, with the dictionary faked', async () => {
		const buildTokenizer = vi.fn(async () => fakeTokenizer);
		const language = new JapaneseLanguage({ buildTokenizer, loadWords });

		await language.load();
		await language.load();

		expect(buildTokenizer).toHaveBeenCalledTimes(1);
		expect(language.tokenize('食べ')[0]).toMatchObject({ lookup: '食べる', label: 'n5', reading: 'たべ' });
	});

	it('can load again after a failed load', async () => {
		const buildTokenizer = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(fakeTokenizer);
		const language = new JapaneseLanguage({ buildTokenizer, loadWords });

		await expect(language.load()).rejects.toThrow('offline');
		await expect(language.load()).resolves.toBeUndefined();
	});

	it('looks a key up on Jisho and returns normalized entries', async () => {
		const request = vi.fn(async () => JSON.stringify(jishoResponse));
		const entries = await new JapaneseLanguage({ request }).lookup('食べる');

		expect(request).toHaveBeenCalledWith(expect.stringContaining(encodeURIComponent('食べる')));
		expect(entries[0].word).toBe('食べる');
	});

	it('shrinks the prefetch budget with each request and refills it after 10 seconds', async () => {
		let time = 0;
		const language = new JapaneseLanguage({ request: async () => '{"data":[]}', now: () => time });

		expect(language.getPrefetchBudget()).toBe(8);
		await language.lookup('a');
		await language.lookup('b');
		expect(language.getPrefetchBudget()).toBe(6);

		time = 10_001;
		expect(language.getPrefetchBudget()).toBe(8);
	});
});
