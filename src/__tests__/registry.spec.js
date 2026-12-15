import { createSite } from '../registry.js';
import { NetflixPlayer } from '../players/NetflixPlayer.js';
import { Player } from '../players/Player.js';
import { describe, expect, it, vi } from 'vitest';

describe('createSite', () => {
	it.each([
		['www.netflix.com', 'Netflix', NetflixPlayer, 'netflix'],
		['www.viki.com', 'Viki', Player, 'viki'],
		['www.iq.com', 'iQiyi', Player, 'iqiyi'],
		['www.iqiyi.com', 'iQiyi', Player, 'iqiyi'],
		['v.youku.com', 'Youku', Player, 'youku'],
		['www.youku.tv', 'Youku', Player, 'youku'],
		['www.youtube.com', 'YouTube', Player, 'youtube'],
	])('pairs %s with its player and source', (hostname, name, PlayerClass, siteName) => {
		const site = createSite(hostname);

		expect(site.name).toBe(name);
		expect(site.player.constructor).toBe(PlayerClass);
		expect(site.source.siteName).toBe(siteName);
	});

	it('warns in the console and returns null when no site matches', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		expect(createSite('example.com')).toBeNull();
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('example.com'));

		warn.mockRestore();
	});
});
