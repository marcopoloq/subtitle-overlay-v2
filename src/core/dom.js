export const OVERLAY_ID = 'tm-external-srt-overlay';

export const $ = (selector, root = document) => root.querySelector(selector);

export function makeElement(tag, className, text) {
	const element = document.createElement(tag);

	if (className) element.className = className;
	if (text !== undefined) element.textContent = text;

	return element;
}

/**
 * Keeps pointer events on interactive overlay elements from reaching the site's player controls
 * (the overlay lives inside the player wrapper in fullscreen, so events would bubble into it).
 */
export function isolatePointerEvents(element) {
	for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick']) {
		element.addEventListener(type, (event) => event.stopPropagation());
	}
}
