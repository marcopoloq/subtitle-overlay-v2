import { $, makeElement, OVERLAY_ID } from './core/dom.js';

const STYLE_ID = 'tm-external-srt-style';

/**
 * Adds the overlay's CSS (captions, settings panel, toggle) to the page once; later calls do nothing.
 * Change caption and setting panel styles here. `labels` is the union of all registered languages' [{key, name, color}] list.
 */
export function addStyles(labels) {
	if ($('#' + STYLE_ID)) return;

	const style = makeElement('style');
	style.id = STYLE_ID;
	style.textContent = `
		#${OVERLAY_ID} {
			position: fixed !important;
			inset: 0 !important;
			z-index: 2147483646 !important;
			pointer-events: none !important;
			font-family: Arial, Helvetica, sans-serif !important;
			color: white !important;
		}

		#${OVERLAY_ID} .tm-srt-captions {
			position: absolute;
			left: 8%;
			right: 8%;
			display: flex;
			flex-direction: column;
			gap: 0.2em;
		}

		#${OVERLAY_ID} .tm-srt-caption {
			text-align: center;
			white-space: pre-line;
			overflow-wrap: break-word;
			line-height: 1.35;
			font-weight: 600;
			text-shadow:
				-2px -2px 2px #000,
				 2px -2px 2px #000,
				-2px  2px 2px #000,
				 2px  2px 2px #000,
				 0 0 5px #000,
				 0 2px 8px #000;
			padding: 0.15em 0.4em;
			box-sizing: border-box;
		}

		#${OVERLAY_ID} .tm-srt-caption:empty:not(.tm-srt-reserved):not(.tm-srt-fixed-lines) {
			display: none;
		}

		#${OVERLAY_ID} .tm-srt-caption.tm-srt-reserved {
			min-height: 1.35em;
			box-sizing: content-box;
		}

		#${OVERLAY_ID} .tm-srt-caption.tm-srt-fixed-lines {
			min-height: 2.7em;
			box-sizing: content-box;
		}

		#${OVERLAY_ID} .tm-srt-word {
			pointer-events: auto;
			cursor: pointer;
		}

		#${OVERLAY_ID} .tm-srt-word rt {
			font-size: 0.5em;
			font-weight: 400;
			line-height: 1;
		}

		#${OVERLAY_ID} .tm-srt-word:hover {
			background: rgba(255, 255, 255, 0.2);
			border-radius: 3px;
		}

		${labels.map(({ key, color }) => `#${OVERLAY_ID} .tm-label-${key} { color: ${color}; }`).join('\n\t\t')}

		#${OVERLAY_ID} .tm-srt-popup {
			position: absolute;
			width: max-content;
			max-width: min(360px, calc(100vw - 32px));
			box-sizing: border-box;
			background: rgba(15, 15, 15, 0.96);
			color: #fff;
			border: 1px solid #777;
			border-radius: 10px;
			padding: 10px 12px;
			font: 14px/1.45 Arial, sans-serif;
			pointer-events: auto;
			box-shadow: 0 3px 16px #0008;
		}

		#${OVERLAY_ID} .tm-srt-popup-title {
			font-size: 20px;
			font-weight: 600;
		}

		#${OVERLAY_ID} .tm-srt-popup-reading {
			color: #bbb;
		}

		#${OVERLAY_ID} .tm-srt-popup-large {
			width: min(560px, calc(100vw - 32px));
			max-width: none;
			max-height: 60vh;
			overflow-y: auto;
		}

		#${OVERLAY_ID} .tm-srt-popup-entry + .tm-srt-popup-entry {
			margin-top: 12px;
			padding-top: 10px;
			border-top: 1px solid #444;
		}

		#${OVERLAY_ID} .tm-srt-popup-meta {
			color: #9ab;
			font-size: 12px;
		}

		#${OVERLAY_ID} .tm-srt-popup-meanings {
			margin: 6px 0 0;
			padding-left: 20px;
		}

		#${OVERLAY_ID} .tm-srt-error {
			margin-top: 7px;
			color: #ff9b9b;
			overflow-wrap: anywhere;
		}

		#${OVERLAY_ID} .tm-srt-panel {
			position: absolute;
			top: 12px;
			right: 12px;
			display: flex;
			gap: 12px;
			width: min(680px, calc(100vw - 32px));
			max-height: calc(100vh - 24px);
			overflow-x: hidden;
			overflow-y: auto;
			background: rgba(15, 15, 15, 0.94);
			color: #fff;
			border: 1px solid #777;
			border-radius: 10px;
			padding: 12px;
			font: 13px/1.45 Arial, sans-serif;
			pointer-events: auto;
			box-shadow: 0 3px 16px #0008;
		}

		#${OVERLAY_ID} .tm-srt-panel,
		#${OVERLAY_ID} .tm-srt-panel * {
			box-sizing: border-box;
		}

		#${OVERLAY_ID} .tm-srt-panel > details,
		#${OVERLAY_ID} .tm-srt-panel .tm-srt-settings {
			flex: 1 1 0;
			min-width: 0;
		}

		#${OVERLAY_ID} .tm-srt-panel.tm-srt-panel > details {
			margin-top: 0;
			padding-top: 0;
			border-top: none;
			padding-right: 12px;
			border-right: 1px solid #555;
		}

		#${OVERLAY_ID} .tm-srt-panel label {
			display: block;
			margin: 8px 0 3px;
		}

		#${OVERLAY_ID} .tm-srt-panel input[type="file"] {
			width: 100%;
			font-size: 12px;
		}

		#${OVERLAY_ID} .tm-srt-panel select,
		#${OVERLAY_ID} .tm-srt-panel input[type="number"] {
			width: 100%;
			padding: 5px;
			background: #222;
			color: white;
			border: 1px solid #777;
			border-radius: 4px;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-inline {
			display: flex;
			align-items: center;
			gap: 8px;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-inline input[type="number"] {
			flex: 1;
			min-width: 0;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-inline-header {
			display: flex;
			justify-content: space-between;
			align-items: baseline;
			margin-bottom: 3px;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-inline input[type="checkbox"] {
			margin: 0;
		}

		#${OVERLAY_ID} .tm-srt-panel button {
			cursor: pointer;
			margin: 5px 4px 0 0;
			padding: 6px 9px;
			border-radius: 5px;
			border: 1px solid #888;
			background: #333;
			color: white;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-hide {
			position: absolute;
			top: -1px;
			right: -1px;
			margin: 0px;
			padding: 8px 10px;
			font: 13px Arial, sans-serif;
		}

		#${OVERLAY_ID} .tm-srt-panel details {
			margin-top: 12px;
			padding-top: 8px;
			border-top: 1px solid #555;
		}

		#${OVERLAY_ID} .tm-srt-panel summary {
			font-size: 13px;
			font-weight: bold;
			cursor: pointer;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-fixed-section > summary {
			list-style: none;
			cursor: default;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-fixed-section > summary::-webkit-details-marker {
			display: none;
		}

		#${OVERLAY_ID} .tm-srt-panel summary:focus-visible {
			outline: 2px solid #8ab4ff;
			outline-offset: 2px;
			border-radius: 3px;
		}

		#${OVERLAY_ID} .tm-srt-panel :disabled {
			opacity: 0.5;
			cursor: not-allowed;
		}

		#${OVERLAY_ID} .tm-srt-cue-list {
			max-height: calc(100vh - 100px);
			overflow-y: auto;
			margin-top: 6px;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-cue {
			display: block;
			width: 100%;
			margin: 0 0 2px;
			padding: 4px 6px;
			text-align: left;
			border-color: transparent;
			background: transparent;
			overflow-wrap: anywhere;
			white-space: pre-line;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-cue:hover {
			background: #333;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-cue.tm-srt-cue-active {
			background: #26456e;
			border-color: #8ab4ff;
		}

		#${OVERLAY_ID} .tm-srt-panel .tm-srt-cue-switch button[aria-pressed="true"] {
			background: #26456e;
			border-color: #8ab4ff;
		}

		#${OVERLAY_ID} .tm-srt-cue-empty {
			margin-top: 7px;
			color: #bbb;
		}

		#${OVERLAY_ID} .tm-srt-status {
			margin-top: 7px;
			color: #ddd;
			overflow-wrap: anywhere;
		}

		#${OVERLAY_ID} .tm-srt-toggle {
			position: absolute;
			top: 12px;
			right: 12px;
			pointer-events: auto;
			background: #171717ef;
			color: white;
			border: 1px solid #aaa;
			border-radius: 6px;
			padding: 8px 10px;
			cursor: pointer;
			font: 13px Arial, sans-serif;
		}

		:fullscreen #${OVERLAY_ID} .tm-srt-toggle {
			display: none;
		}

		#${OVERLAY_ID} .tm-srt-caption.tm-srt-concealed {
			visibility: hidden;
		}

		#${OVERLAY_ID} .tm-srt-hidden {
			display: none !important;
		}
	`;
	document.head.appendChild(style);
}
