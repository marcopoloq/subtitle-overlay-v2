import { CapturedSource } from './CapturedSource.js';
import { parseSrt } from '../subtitles/srtParser.js';
import { isAss, parseAss } from '../subtitles/assParser.js';
import { isIqiyiXml, parseIqiyiXml } from '../subtitles/iqiyiParser.js';

/**
 * iQiyi: XML subtitle files on meta.video.iqiyi.com (e.g. /20261119/53/7f/<hash>.xml?lid=3), captured once a subtitle is picked.
 * The `lid` query parameter is not used; the language comes from the content.
 * Page paths: /play/<slug>-<id> (iq.com) or /v_<id>.html (iqiyi.com).
 */
export class IqiyiSource extends CapturedSource {
	constructor() {
		super({
			parse: (text) => isIqiyiXml(text) ? parseIqiyiXml(text) : isAss(text) ? parseAss(text) : parseSrt(text),
			hostPattern: /(?:^|\.)(?:iq|iqiyi)\.com$/,
			subtitlePattern: /\.(?:srt|vtt|webvtt|ass)(?:[?#]|$)|\/\/meta\.video\.[^/]+\/[^?#]*\.xml(?:[?#]|$)/i,
			videoIdFromPath: (path) => (/\/play\/[^/]*?([a-z0-9]+)$/i.exec(path) || /\/v_([a-z0-9]+)\.html/i.exec(path) || [])[1],
		});
	}
}
