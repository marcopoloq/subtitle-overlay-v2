import { CapturedSource } from './CapturedSource.js';
import { parseSrt } from '../subtitles/srtParser.js';
import { isAss, parseAss } from '../subtitles/assParser.js';

/**
 * Youku: .ass/.srt/.vtt files (from sub.ykimg.com) captured from the player's requests.
 * Page paths: /v_show/id_<id>.html (youku.com) or /v?vid=<id> (youku.tv).
 */
export class YoukuSource extends CapturedSource {
	constructor() {
		super({
			parse: (text) => isAss(text) ? parseAss(text) : parseSrt(text),
			hostPattern: /(?:^|\.)(?:youku\.(?:com|tv)|cibntv\.net|alicdn\.com|ykimg\.com)$/,
			videoIdFromPath: (path) => (/\/id_([a-z0-9=]+)\.html/i.exec(path) || [])[1],
		});
	}
}
