import { createIndexedDbStore } from '../core/db.js';

const EMPTY_RESULT_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * Dictionary lookups of one language module cached in memory (with in-flight dedup), then in IndexedDB, then asked from the module.
 * Non-empty results never expire; empty ones (e.g. names) expire after 12 hours. Failures are never cached.
 */
export class LookupCache {
	constructor(language, { store = createIndexedDbStore('lookup'), now = Date.now } = {}) {
		this.language = language;
		this.store = store;
		this.now = now;
		this.memory = new Map();
	}

	storageKey(key) {
		return `${this.language.code}:${key}`;
	}

	async readStored(key) {
		try {
			const stored = await this.store.get(this.storageKey(key));
			if (stored && (stored.expiresAt === null || stored.expiresAt > this.now())) return stored.entries;
		} catch {
			// Store unavailable; treat as a miss.
		}

		return null;
	}

	async load(key) {
		const stored = await this.readStored(key);
		if (stored) return stored;

		const entries = await this.language.lookup(key);

		try {
			const expiresAt = entries.length > 0 ? null : this.now() + EMPTY_RESULT_TTL_MS;
			await this.store.put(this.storageKey(key), { entries, expiresAt });
		} catch {
			// Not persisted; asked again next session.
		}

		return entries;
	}

	/**
	 * The normalized entries for a lookup key.
	 */
	get(key) {
		if (!this.memory.has(key)) {
			// Cache the in-flight promise so concurrent lookups share one request; drop it on failure so later calls retry.
			const lookup = this.load(key);
			this.memory.set(key, lookup);
			lookup.catch(() => this.memory.delete(key));
		}

		return this.memory.get(key);
	}

	/**
	 * Warms the cache for keys (nearest first): asks for at most the module's remaining budget and drops the rest.
	 */
	async prefetch(keys) {
		const budget = this.language.getPrefetchBudget();
		const cold = [];

		for (const key of new Set(keys)) {
			if (cold.length >= budget) break;
			if (!this.memory.has(key) && !await this.readStored(key)) cold.push(key);
		}

		await Promise.allSettled(cold.map((key) => this.get(key)));
	}
}
