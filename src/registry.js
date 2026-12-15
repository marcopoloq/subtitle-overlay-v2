import { createLibraryStore } from './core/db.js';
import { IqiyiSource } from './sources/IqiyiSource.js';
import { NetflixPlayer } from './players/NetflixPlayer.js';
import { NetflixSource } from './sources/NetflixSource.js';
import { Player } from './players/Player.js';
import { SubtitleLibrary } from './library/SubtitleLibrary.js';
import { VikiSource } from './sources/VikiSource.js';
import { withLibrary } from './library/withLibrary.js';
import { YoukuSource } from './sources/YoukuSource.js';
import { YouTubeSource } from './sources/YouTubeSource.js';

/**
 * Hostname to the Player and SubtitleSource of that site.
 */
const SITES = [
	{ name: 'Netflix', hostPattern: /(?:^|\.)netflix\.com$/, Player: NetflixPlayer, Source: NetflixSource },
	{ name: 'Viki', hostPattern: /(?:^|\.)viki\.com$/, Player, Source: VikiSource },
	{ name: 'iQiyi', hostPattern: /(?:^|\.)(?:iq|iqiyi)\.com$/, Player, Source: IqiyiSource },
	{ name: 'Youku', hostPattern: /(?:^|\.)youku\.(?:com|tv)$/, Player, Source: YoukuSource },
	{ name: 'YouTube', hostPattern: /(?:^|\.)youtube\.com$/, Player, Source: YouTubeSource },
];

/**
 * A paired {name, player, source} for the hostname; null (with a console warning) when no site matches.
 */
export function createSite(hostname) {
	const match = SITES.find(({ hostPattern }) => hostPattern.test(hostname));

	if (!match) {
		console.warn(`[subtitle-overlay] No supported site matches "${hostname}".`);
		return null;
	}

	const { name, Player: SitePlayer, Source } = match;
	const source = withLibrary(new Source(), new SubtitleLibrary(createLibraryStore()), name.toLowerCase());
	return { name, player: new SitePlayer(), source };
}
