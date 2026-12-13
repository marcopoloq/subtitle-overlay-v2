import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const root = import.meta.dirname;

/**
 * Dev server for trying the overlay without Tampermonkey or Netflix (see dev/index.html).
 */
export default defineConfig({
	root,
	publicDir: false,
	server: {
		open: true,
		host: 'localhost',
		fs: { allow: [resolve(root, '..')] },
	},
});
