import { describe, expect, it } from 'vitest';
import { isIqiyiXml, parseIqiyiXml } from '../subtitles/iqiyiParser.js';

const style = '<style name="style" version="2"><position alignment="BottomCenter" horizontal-margin="50%" vertical-margin="94%"/></style>';
const xml = `<xml>
<dia><st>22930</st><et>26390</et><sub><![CDATA[the emperor began considering
moving the capital to Jinling.]]></sub>${style}</dia>
<dia><st>20380</st><et>22930</et><sub><![CDATA[In the first year of the Hongxi reign]]></sub>${style}</dia>
<dia><st>30000</st><et>29000</et><sub><![CDATA[backwards]]></sub></dia>
<dia><st>31000</st><et>32000</et><sub><![CDATA[]]></sub></dia>
<dia><st>33000</st><et>34000</et><sub>Tom &amp; Jerry</sub></dia>
</xml>`;

describe('parseIqiyiXml', () => {
	it('parses dia entries into cues sorted by start and drops bad entries', () => {
		expect(parseIqiyiXml(xml)).toEqual([
			{ start: 20380, end: 22930, text: 'In the first year of the Hongxi reign' },
			{ start: 22930, end: 26390, text: 'the emperor began considering\nmoving the capital to Jinling.' },
			{ start: 33000, end: 34000, text: 'Tom & Jerry' },
		]);
	});

	it('is recognised by isIqiyiXml', () => {
		expect(isIqiyiXml(xml)).toBe(true);
		expect(isIqiyiXml('WEBVTT')).toBe(false);
	});
});
