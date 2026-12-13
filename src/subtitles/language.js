const SAMPLE_CUES = 30;
// Youku names the ASS style after the language, e.g. 优酷剧集英语 ("Youku drama English").
const STYLE_LANGUAGES = [
	[/英语|英文/, 'en'],
	[/日语|日文/, 'ja'],
	[/韩语|韩文/, 'ko'],
	[/中文|国语|汉语|简体|繁体/, 'zh'],
];

/**
 * Language code of a subtitle file, from the ASS style name in its text or else the script of the first parsed cues; '' when unknown.
 */
export function detectLanguage(text, cues) {
	const style = /^Dialogue:\s*[^,]*,[^,]*,[^,]*,([^,]*),/im.exec(text);
	const byStyle = style && STYLE_LANGUAGES.find(([pattern]) => pattern.test(style[1]));
	if (byStyle) return byStyle[1];

	const sample = cues.slice(0, SAMPLE_CUES).map((cue) => cue.text).join('\n');
	const count = (pattern) => (sample.match(pattern) || []).length;
	const kana = count(/[\u3040-\u30FF]/g);
	const hangul = count(/[\uAC00-\uD7AF]/g);
	const han = count(/[\u4E00-\u9FFF]/g);
	const latin = count(/[A-Za-z]/g);

	if (kana > 0 && kana >= han / 10) return 'ja';
	if (hangul > han && hangul > latin) return 'ko';
	if (han > latin) return 'zh';

	return latin > 0 ? 'en' : '';
}
