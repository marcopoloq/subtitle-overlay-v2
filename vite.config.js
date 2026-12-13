import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = import.meta.dirname;

/**
 * Prepends the Tampermonkey header after minification, which would otherwise strip it.
 */
const userscriptHeader = () => ({
	name: 'userscript-header',
	generateBundle(options, bundle) {
		const header = readFileSync(resolve(root, 'header.txt'), 'utf8').trimEnd();

		for (const file of Object.values(bundle)) {
			if (file.type === 'chunk') {
				file.code = header + '\n' + file.code;
			}
		}
	},
});

/**
 * Bundles src/ into a single IIFE userscript with the Tampermonkey header on top.
 */
export default defineConfig(({ mode }) => ({
	root,
	publicDir: false,
	plugins: [userscriptHeader()],
	build: {
		outDir: resolve(root, 'dist'),
		emptyOutDir: true,
		minify: mode !== 'development',
		lib: {
			entry: resolve(root, 'src/main.js'),
			name: 'SubtitleOverlayV2',
			formats: ['iife'],
			fileName: () => 'subtitle-overlay-v2.user.js',
		},
	},
}));
