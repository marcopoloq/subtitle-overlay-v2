import { createSite } from '../registry.js';
import { IqiyiSource } from '../sources/IqiyiSource.js';
import { NetflixPlayer } from '../players/NetflixPlayer.js';
import { NetflixSource } from '../sources/NetflixSource.js';
import { Player } from '../players/Player.js';
import { VikiSource } from '../sources/VikiSource.js';
import { YoukuSource } from '../sources/YoukuSource.js';
import { describe, expect, it, vi } from 'vitest';

describe('createSite', () => {
	it.each([
		['www.netflix.com', 'Netflix', NetflixPlayer, NetflixSource],
		['www.viki.com', 'Viki', Player, VikiSource],
		['www.iq.com', 'iQiyi', Player, IqiyiSource],
		['www.iqiyi.com', 'iQiyi', Player, IqiyiSource],
		['v.youku.com', 'Youku', Player, YoukuSource],
		['www.youku.tv', 'Youku', Player, YoukuSource],
	])('pairs %s with its player and source', (hostname, name, PlayerClass, SourceClass) => {
		const site = createSite(hostname);

		expect(site.name).toBe(name);
		expect(site.player.constructor).toBe(PlayerClass);
		expect(site.source).toBeInstanceOf(SourceClass);
	});

	it('warns in the console and returns null when no site matches', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		expect(createSite('example.com')).toBeNull();
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('example.com'));

		warn.mockRestore();
	});
});
