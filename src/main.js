import { createSite } from './registry.js';
import { start } from './app.js';

/*
 * Subtitle overlay v2: shows local SRT or site subtitle tracks over Netflix, Viki, Youku, iQiyi and YouTube.
 * The hostname registry pairs a Player (video control) with a SubtitleSource (track discovery, fetching, parsing).
 */
const site = createSite(location.hostname);

if (site) {
	// The hook must be installed before the player requests its manifest or subtitles (@run-at document-start).
	site.source.install();
	start(site);
}
