import { LookupCache } from '../languages/LookupCache.js';
import { describe, expect, it, vi } from 'vitest';

const ENTRY = [{ word: '犬', reading: 'いぬ', meanings: [{ partOfSpeech: 'Noun', glosses: ['dog'] }] }];

function makeStore() {
	const data = new Map();

	return { data, get: vi.fn(async (key) => data.get(key)), put: vi.fn(async (key, value) => data.set(key, value)) };
}

function makeLanguage(lookup = async () => ENTRY, budget = Infinity) {
	return { code: 'xx', lookup: vi.fn(lookup), getPrefetchBudget: () => budget };
}

describe('LookupCache.get', () => {
	it('shares one request between concurrent lookups and answers repeats from memory', async () => {
		const language = makeLanguage();
		const cache = new LookupCache(language, { store: makeStore() });

		const results = await Promise.all([cache.get('犬'), cache.get('犬')]);
		await cache.get('犬');

		expect(results[0]).toBe(ENTRY);
		expect(language.lookup).toHaveBeenCalledTimes(1);
	});

	it('stores under language and key, and reads a stored entry without asking the module', async () => {
		const store = makeStore();
		await new LookupCache(makeLanguage(), { store }).get('犬');

		expect([...store.data.keys()]).toEqual(['xx:犬']);

		const language = makeLanguage();
		expect(await new LookupCache(language, { store }).get('犬')).toEqual(ENTRY);
		expect(language.lookup).not.toHaveBeenCalled();
	});

	it('expires empty results after 12 hours but keeps non-empty ones', async () => {
		let time = 0;
		const store = makeStore();
		const language = makeLanguage(async (key) => key === 'name' ? [] : ENTRY);

		await new LookupCache(language, { store, now: () => time }).get('name');
		await new LookupCache(language, { store, now: () => time }).get('犬');
		time = 13 * 60 * 60 * 1000;
		const later = new LookupCache(language, { store, now: () => time });
		await later.get('name');
		await later.get('犬');

		expect(language.lookup.mock.calls.map(([key]) => key)).toEqual(['name', '犬', 'name']);
	});

	it('does not cache a failure', async () => {
		const language = makeLanguage();
		language.lookup.mockRejectedValueOnce(new Error('rate limited'));
		const cache = new LookupCache(language, { store: makeStore() });

		await expect(cache.get('犬')).rejects.toThrow('rate limited');
		expect(await cache.get('犬')).toEqual(ENTRY);
	});

	it('treats a broken store as a miss', async () => {
		const store = { get: async () => {
			throw new Error('no db');
		}, put: async () => {
			throw new Error('no db');
		} };

		expect(await new LookupCache(makeLanguage(), { store }).get('犬')).toEqual(ENTRY);
	});
});

describe('LookupCache.prefetch', () => {
	it('asks for at most the remaining budget, nearest first, skipping known keys', async () => {
		const language = makeLanguage(async () => ENTRY, 2);
		const cache = new LookupCache(language, { store: makeStore() });
		await cache.get('a');
		language.lookup.mockClear();

		await cache.prefetch(['a', 'b', 'b', 'c', 'd']);

		expect(language.lookup.mock.calls.map(([key]) => key)).toEqual(['b', 'c']);
	});

	it('sends nothing when the budget is spent', async () => {
		const language = makeLanguage(async () => ENTRY, 0);
		await new LookupCache(language, { store: makeStore() }).prefetch(['a']);

		expect(language.lookup).not.toHaveBeenCalled();
	});
});
