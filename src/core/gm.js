/* global GM_xmlhttpRequest */

/**
 * Promise wrapper around GM_xmlhttpRequest (cross-origin, unlike fetch inside the userscript sandbox).
 * responseType is 'arraybuffer' or 'text'.
 */
export function gmRequest(url, responseType = 'text') {
	return new Promise((resolve, reject) => {
		GM_xmlhttpRequest({
			method: 'GET',
			url,
			responseType,
			onload: (response) => {
				if (response.status >= 200 && response.status < 300) {
					resolve(response.response);
				} else {
					reject(new Error(`HTTP ${response.status} for ${url}`));
				}
			},
			onerror: () => reject(new Error(`Network error for ${url}`)),
			ontimeout: () => reject(new Error(`Timeout for ${url}`)),
		});
	});
}
