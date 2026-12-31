import { addStyles } from '../styles.js';
import { afterEach, describe, expect, it } from 'vitest';

describe('fullscreen toggle', () => {
	afterEach(() => {
		document.head.replaceChildren();
	});

	it('hides the toggle button in fullscreen', () => {
		addStyles([]);

		const css = document.getElementById('tm-external-srt-style').textContent;
		expect(css).toMatch(/:fullscreen\s+#tm-external-srt-overlay\s+\.tm-srt-toggle\s*\{\s*display:\s*none;\s*\}/);
	});
});
