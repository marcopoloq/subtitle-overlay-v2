const DB_NAME = 'tm-subtitle-overlay-v2';
const DB_VERSION = 1;
const STORE_NAMES = ['dictionary', 'lookup'];

let databasePromise = null;

/**
 * Opens the shared IndexedDB once. Each store is created only if missing, so older versions keep their data.
 */
export function openDatabase() {
	databasePromise ??= new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);

		request.onupgradeneeded = () => {
			for (const name of STORE_NAMES) {
				if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
		// Another tab still holds an older version open, so the upgrade cannot start; fail instead of hanging every lookup.
		request.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab'));
	});

	databasePromise.catch(() => {
		databasePromise = null;
	});

	return databasePromise;
}

/**
 * Key-value access to one object store; callers treat any rejection as a cache miss.
 */
export function createIndexedDbStore(storeName) {
	const run = async (mode, action) => {
		const database = await openDatabase();

		return new Promise((resolve, reject) => {
			const transaction = database.transaction(storeName, mode);
			const request = action(transaction.objectStore(storeName));

			transaction.oncomplete = () => resolve(request.result);
			transaction.onerror = () => reject(transaction.error);
			// A commit failure (e.g. quota) aborts without firing error, which would leave the caller hanging.
			transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted'));
		});
	};

	return {
		get: (key) => run('readonly', (store) => store.get(key)),
		put: (key, value) => run('readwrite', (store) => store.put(value, key)),
	};
}

const LIBRARY_DB_NAME = 'tm-subtitle-library';
const LIBRARY_DB_VERSION = 1;

/**
 * Opens the downloader's subtitle database read-only; null when it does not exist yet.
 */
function openLibraryDatabase() {
	return new Promise((resolve) => {
		const request = indexedDB.open(LIBRARY_DB_NAME, LIBRARY_DB_VERSION);

		request.onupgradeneeded = () => request.transaction.abort();
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => resolve(null);
		request.onblocked = () => resolve(null);
	});
}

/**
 * Read-only access to the downloader's `subtitles` store; a missing database or store reads as empty.
 */
export function createLibraryStore() {
	return {
		async getAllFromIndex(indexName, key) {
			const database = await openLibraryDatabase();
			if (!database) return [];

			try {
				return await new Promise((resolve, reject) => {
					const transaction = database.transaction('subtitles', 'readonly');
					const request = transaction.objectStore('subtitles').index(indexName).getAll(key);

					request.onsuccess = () => resolve(request.result);
					transaction.onerror = () => reject(transaction.error);
					transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted'));
				});
			} catch {
				return [];
			} finally {
				database.close();
			}
		},
	};
}
