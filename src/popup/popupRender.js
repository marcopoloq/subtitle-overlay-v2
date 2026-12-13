import { makeElement } from '../core/dom.js';

/**
 * The entry that matches the looked-up key, else the first (modules list the best match first).
 */
function pickEntry(entries, key) {
	return entries.find((entry) => entry.word === key || entry.reading === key) || entries[0] || null;
}

function renderEmpty(key) {
	const container = makeElement('div');

	container.appendChild(makeElement('div', 'tm-srt-popup-title', key));
	container.appendChild(makeElement('div', 'tm-srt-popup-body', 'No dictionary result.'));

	return container;
}

function renderHeading(parent, entry) {
	parent.appendChild(makeElement('div', 'tm-srt-popup-title', entry.word));
	if (entry.reading) parent.appendChild(makeElement('div', 'tm-srt-popup-reading', entry.reading));
}

/**
 * Compact popup: the best entry with its first three meanings (three glosses each).
 */
export function renderCompactEntry(key, entries) {
	const entry = pickEntry(entries, key);
	if (!entry) return renderEmpty(key);

	const container = makeElement('div');
	renderHeading(container, entry);

	const list = makeElement('ol', 'tm-srt-popup-meanings');
	for (const meaning of entry.meanings.slice(0, 3)) {
		list.appendChild(makeElement('li', '', meaning.glosses.slice(0, 3).join(', ')));
	}
	container.appendChild(list);

	return container;
}

/**
 * Pinned popup: every entry with all its meanings and their part of speech.
 */
export function renderFullEntries(key, entries) {
	if (!entries.length) return renderEmpty(key);

	const container = makeElement('div');

	for (const entry of entries) {
		const section = makeElement('div', 'tm-srt-popup-entry');
		renderHeading(section, entry);

		const list = makeElement('ol', 'tm-srt-popup-meanings');
		for (const meaning of entry.meanings) {
			const item = makeElement('li');

			if (meaning.partOfSpeech) item.appendChild(makeElement('div', 'tm-srt-popup-meta', meaning.partOfSpeech));
			item.appendChild(makeElement('div', '', meaning.glosses.join('; ')));
			list.appendChild(item);
		}
		section.appendChild(list);
		container.appendChild(section);
	}

	return container;
}
