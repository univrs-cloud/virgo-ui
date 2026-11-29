import { LitElement, html, css } from 'lit';

const CASCADE_STEP = 24;
const CASCADE_COUNT = 8;
const DEFAULT_SHARE = 0.45;
const LOADING_TIMEOUT = 20000;

export class WindowManager extends LitElement {
	static styles = [css`
		:host { position: fixed; inset: 0; z-index: 1040; display: block; overflow: clip; pointer-events: none; }
		@media (max-width: 991.98px) { :host { display: none; } }
	`];

	#counter = 0;
	#frame = null;

	constructor() {
		super();
		this.addEventListener('window-change', this.#onWindowChange);

		window.windowManager = this;
	}

	connectedCallback() {
		super.connectedCallback();
		window.addEventListener('resize', this.#layout);
		window.addEventListener('blur', this.#onBlur);
		document.body.addEventListener('transitionrun', this.#onMenuTransitionRun);
		document.body.addEventListener('transitionend', this.#onMenuTransitionEnd);
		document.body.addEventListener('transitioncancel', this.#onMenuTransitionEnd);
	}

	disconnectedCallback() {
		super.disconnectedCallback();
		window.removeEventListener('resize', this.#layout);
		window.removeEventListener('blur', this.#onBlur);
		document.body.removeEventListener('transitionrun', this.#onMenuTransitionRun);
		document.body.removeEventListener('transitionend', this.#onMenuTransitionEnd);
		document.body.removeEventListener('transitioncancel', this.#onMenuTransitionEnd);
		cancelAnimationFrame(this.#frame);
	}

	get available() {
		return window.matchMedia('(min-width: 992px)').matches;
	}

	get windows() {
		return [...this.querySelectorAll(':scope > u-window:not([closing])')];
	}

	open(options = {}) {
		if (!this.available) {
			return null;
		}

		const url = String(options.url ?? '').toLowerCase();
		const existing = this.windows.find((item) => { return (url !== '' && item.dataset.url === url) || (options.content && item.contains(options.content)); });
		if (existing) {
			existing.restore();
			return existing;
		}

		this.#layout();
		const item = document.createElement('u-window');
		const width = options.width ?? Math.round(this.clientWidth * DEFAULT_SHARE);
		const height = options.height ?? Math.round(this.clientHeight * DEFAULT_SHARE);
		const offset = (this.windows.length % CASCADE_COUNT) * CASCADE_STEP;
		item.id = `window-${++this.#counter}`;
		item.label = options.label ?? '';
		item.icon = options.icon ?? '';
		item.type = options.type ?? '';
		item.maximized = options.maximized ?? true;
		item.minimized = options.minimized ?? false;
		item.width = width;
		item.height = height;
		item.snap = options.snap ?? '';
		item.origin = options.origin ?? null;
		item.x = Math.max(0, Math.round((this.clientWidth - width) / 2)) + offset;
		item.y = Math.max(0, Math.round((this.clientHeight - height) / 2)) + offset;
		if (options.url) {
			item.dataset.url = url;
			item.dataset.src = options.url;
		}
		if (options.content) {
			item.append(options.content);
		}
		this.append(item);
		this.#load(item);
		item.fit();
		return item;
	}

	background() {
		this.windows.forEach((item) => {
			if (item.maximized && !item.minimized) {
				item.minimize();
			}
		});
	}

	closeAll() {
		this.windows.forEach((item) => { item.close(); });
	}

	render() {
		return html`<slot @slotchange=${this.#notify}></slot>`;
	}

	#load(item) {
		if (item.minimized || !item.dataset.src || item.querySelector(':scope > iframe')) {
			return;
		}

		const frame = document.createElement('iframe');
		frame.className = 'flex-grow-1 w-100 border-0';
		frame.allow = 'clipboard-read; clipboard-write; fullscreen; camera; microphone; display-capture; autoplay';
		frame.referrerPolicy = 'no-referrer';
		frame.src = item.dataset.src;
		frame.addEventListener('load', () => { item.loading = false; }, { once: true });
		setTimeout(() => { item.loading = false; }, LOADING_TIMEOUT);
		item.loading = true;
		item.append(frame);
	}

	#layout = () => {
		const rect = document.querySelector('main')?.getBoundingClientRect();
		this.style.left = `${rect?.left ?? 0}px`;
		this.style.top = `${Math.max(rect?.top ?? 0, 0)}px`;
		this.style.right = `${Math.max(window.innerWidth - (rect?.right ?? window.innerWidth), 0)}px`;
		this.style.bottom = `${Math.max(window.innerHeight - (rect?.bottom ?? window.innerHeight), 0)}px`;
		if (this.available) {
			this.windows.forEach((item) => { item.fit(); });
		}
	};

	#onMenuTransitionRun = (event) => {
		if (event.target !== document.body || event.propertyName !== '--menu-width') {
			return;
		}

		cancelAnimationFrame(this.#frame);
		const step = () => {
			this.#layout();
			this.#frame = requestAnimationFrame(step);
		};
		step();
	};

	#onMenuTransitionEnd = (event) => {
		if (event.target !== document.body || event.propertyName !== '--menu-width') {
			return;
		}

		cancelAnimationFrame(this.#frame);
		this.#frame = null;
	};

	#onBlur = () => {
		setTimeout(() => { document.activeElement?.closest?.('u-window')?.raise(); });
	};

	#onWindowChange = (event) => {
		this.#layout();
		this.#load(event.target);
		this.#notify();
	};

	#notify = () => {
		this.dispatchEvent(new CustomEvent('windows-change'));
	};
}

customElements.define('u-window-manager', WindowManager);
