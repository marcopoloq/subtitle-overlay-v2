import { loadJlptWords } from '../languages/japanese/jlptWords.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map();

vi.mock('../core/db.js', () => ({
	createIndexedDbStore: () => ({
		get: async (key) => store.get(key),
		put: async (key, value) => store.set(key, value),
	}),
}));

beforeEach(() => store.clear());

describe('loadJlptWords', () => {
	it('fetches the word lists once and serves them from the cache afterwards', async () => {
		const request = vi.fn(async () => '{"N5":"犬"}');

		expect(await loadJlptWords(request)).toEqual({ N5: '犬' });
		expect(await loadJlptWords(request)).toEqual({ N5: '犬' });
		expect(request).toHaveBeenCalledTimes(1);
		expect(request).toHaveBeenCalledWith(expect.stringContaining('jlptWords.json'));
	});

	it('still loads when the cache cannot be written', async () => {
		store.set = () => {
			throw new Error('quota');
		};

		expect(await loadJlptWords(async () => '{"N5":"犬"}')).toEqual({ N5: '犬' });
	});
});
