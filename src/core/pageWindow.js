/**
 * The page's own window: with @grant the script runs in a sandbox, but the players use the page's fetch, XMLHttpRequest, JSON and globals.
 * Read lazily so tests can define unsafeWindow after import.
 */
export function getPageWindow() {
	return typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
}
