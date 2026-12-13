import { LanguageSession } from './LanguageSession.js';
import { LookupCache } from './LookupCache.js';
import { getLanguage, saveLanguageCode } from './registry.js';

/**
 * A caption slot's active language and its {session, cache}. Each language keeps its own module, session and cache
 * for the whole page life, so switching back does not reload anything. Nothing loads until the session is asked to.
 */
export class ActiveLanguage {
	constructor(slotName, code, { createCache = (language) => new LookupCache(language) } = {}) {
		this.slotName = slotName;
		this.code = code;
		this.createCache = createCache;
		this.entries = new Map();
		this.sessionListeners = [];
		this.switchListeners = [];
	}

	/**
	 * The {session, cache} of the active language.
	 */
	get current() {
		return this.entryOf(this.code);
	}

	entryOf(code) {
		if (!this.entries.has(code)) {
			const language = getLanguage(code);
			const session = new LanguageSession(language);

			session.subscribe(() => this.sessionListeners.forEach((listener) => listener(session)));
			this.entries.set(code, { session, cache: this.createCache(language) });
		}

		return this.entries.get(code);
	}

	/**
	 * Calls `listener(session)` after a status change of the active language's session only.
	 */
	onSessionChange(listener) {
		this.sessionListeners.push((session) => {
			if (session === this.current.session) listener(session);
		});
	}

	/**
	 * Calls `listener({session, cache})` after the active language was switched.
	 */
	onSwitch(listener) {
		this.switchListeners.push(listener);
	}

	/**
	 * Makes the language active and remembers it; does nothing when it is active already.
	 */
	select(code) {
		if (code === this.code) return;

		this.code = code;
		saveLanguageCode(this.slotName, code);
		this.switchListeners.forEach((listener) => listener(this.current));
	}
}
