/**
 * Loading state of the active language module. Playback and hotkeys never wait for it: cues show as plain text
 * until `load()` resolves, and a failed load is tried again the next time `ensureLoaded()` is called.
 */
export class LanguageSession {
	constructor(language) {
		this.language = language;
		this.status = 'idle';
		this.errorMessage = '';
		this.listeners = [];
	}

	get isReady() {
		return this.status === 'ready';
	}

	/**
	 * Calls `listener` after every status change.
	 */
	subscribe(listener) {
		this.listeners.push(listener);
	}

	/**
	 * Starts loading unless it is loading or loaded already; a failed earlier attempt is retried.
	 */
	ensureLoaded() {
		if (this.status === 'loading' || this.status === 'ready') return;

		this.setStatus('loading', '');
		this.language.load().then(
			() => this.setStatus('ready', ''),
			(error) => {
				console.error('Subtitle overlay: language module failed to load', error);
				this.setStatus('error', error.message);
			},
		);
	}

	setStatus(status, errorMessage) {
		this.status = status;
		this.errorMessage = errorMessage;
		this.listeners.forEach((listener) => listener(this));
	}
}
