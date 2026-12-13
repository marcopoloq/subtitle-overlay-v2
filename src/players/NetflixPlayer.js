import { getPageWindow } from '../core/pageWindow.js';
import { Player } from './Player.js';

/**
 * Netflix errors when video.currentTime is set, so seek, play and pause go through its (undocumented) player API.
 */
export class NetflixPlayer extends Player {
	seek(ms) {
		if (!Number.isFinite(ms)) return false;
		return this.callNetflixPlayer((player) => player.seek(Math.round(ms)));
	}
	play() {
		return this.callNetflixPlayer((player) => player.play());
	}
	pause() {
		return this.callNetflixPlayer((player) => player.pause());
	}

	getNetflixPlayer() {
		try {
			const { videoPlayer } = getPageWindow().netflix.appContext.state.playerApp.getAPI();
			return videoPlayer.getVideoPlayerBySessionId(videoPlayer.getAllPlayerSessionIds()[0]) || null;
		} catch {
			return null;
		}
	}

	callNetflixPlayer(action) {
		try {
			const player = this.getNetflixPlayer();
			if (!player) return false;
			action(player);

			return true;
		} catch {
			return false;
		}
	}
}
