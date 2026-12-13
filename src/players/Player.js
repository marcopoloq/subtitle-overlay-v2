/**
 * Base player: controls the page's <video> element directly. Hotkeys and the overlay only use this API (times in ms).
 * Sites whose player rejects direct video control (Netflix) override seek/play/pause.
 */
export class Player {
	constructor() {
		this.activeVideo = null;
	}

	/**
	 * The largest <video> on the page (kept while it stays connected); null when there is none.
	 */
	getVideo() {
		if (this.activeVideo && this.activeVideo.isConnected) return this.activeVideo;

		const videos = [...document.querySelectorAll('video')];
		const area = (video) => {
			const rect = video.getBoundingClientRect();
			return rect.width * rect.height;
		};

		videos.sort((a, b) => area(b) - area(a));
		this.activeVideo = videos[0] ?? null;
		return this.activeVideo;
	}

	/**
	 * The element the captions are centred on; on some sites (Youku) the player does not fill the window.
	 */
	getCaptionFrame() {
		return this.getVideo();
	}

	get currentTime() {
		const video = this.getVideo();
		return video ? video.currentTime * 1000 : NaN;
	}

	get isPaused() {
		return this.getVideo()?.paused ?? true;
	}

	/**
	 * Seeks to a time in ms; true when the call was made.
	 */
	seek(ms) {
		const video = this.getVideo();
		if (!video || !Number.isFinite(ms)) return false;

		video.currentTime = ms / 1000;
		return true;
	}

	play() {
		const video = this.getVideo();
		if (!video) return false;

		video.play();
		return true;
	}

	pause() {
		const video = this.getVideo();
		if (!video) return false;

		video.pause();
		return true;
	}
}
