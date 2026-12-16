import { LitElement, html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { sheet } from '../styles.js';
import Tagify from '@yaireo/tagify';

export class Input extends LitElement {
	static formAssociated = true;
	static styles = [sheet];

	static get properties() {
		return {
			type: { type: String, reflect: true },
			value: { type: String },
			label: { type: String, reflect: true },
			placeholder: { type: String, reflect: true },
			noFloating: { type: Boolean, reflect: true, attribute: 'no-floating' },
			tip: { type: String, reflect: true },
			disabled: { type: Boolean, reflect: true },
			readonly: { type: Boolean, reflect: true },
			autocomplete: { type: String, reflect: true },
			error: { type: String },
			showPassword: { type: Boolean, state: true, attribute: false }
		};
	}

	#value = '';
	#error = '';
	#initialValue = '';
	#initialTip = '';
	#initialDisabled = false;
	#initialReadonly = false;
	#hasPrefix = false;
	#hasSuffix = false;
	#tooltip = null;
	#tagify = null;

	constructor() {
		super();
		this.internals = this.attachInternals();
		this.showPassword = false;
		this.type = 'text';
		this.label = '';
		this.noFloating = false;
		this.placeholder = '';
		this.tip = '';
		this.autocomplete = '';
		this.disabled = false;
		this.readonly = false;
	}

	set value(value) {
		if (value === this.#value) {
			return;
		}

		const oldValue = this.#value;
		this.#value = value;
		this.requestUpdate('value', oldValue);
		this.internals.setFormValue(value);
		this.dispatchEvent(new CustomEvent('value-changed', { detail: value, bubbles: true, composed: true }));
	}

	get value() {
		return this.#value;
	}

	set error(value) {
		const oldValue = this.#error;
		this.#error = value;
		this.classList.toggle('is-invalid', Boolean(value));
		this.requestUpdate('error', oldValue);
	}
	
	get error() {
		return this.#error;
	}

	set tags(value) {
		if (this.#tagify) {
			this.#tagify.removeAllTags();
			this.#tagify.addTags(value);
		}
	}

	connectedCallback() {
		super.connectedCallback();
		this.#initialValue = this.value;
		this.#initialTip = this.tip;
		this.#initialDisabled = this.hasAttribute('disabled');
		this.#initialReadonly = this.hasAttribute('readonly');
		this.internals.setFormValue(this.value);
		// Check for slotted content in light DOM before first render
		this.#hasPrefix = this.querySelector('[slot="prefix"]') !== null;
		this.#hasSuffix = this.querySelector('[slot="suffix"]') !== null;
	}

	disconnectedCallback() {
		super.disconnectedCallback();
		this.#tooltip?.dispose();
		this.#tooltip = null;
	}

	formResetCallback() {
		this.value = this.#initialValue;
		this.tip = this.#initialTip;
		this.disabled = this.#initialDisabled;
		this.readonly = this.#initialReadonly;
		this.error = '';
		this.showPassword = false;
		if (this.#tagify) {
			this.#tagify.removeAllTags();
		}
	}

	firstUpdated() {
		const label = this.renderRoot.querySelector('label');
		if (label) {
			this.#tooltip = new bootstrap.Tooltip(label, { container: this.closest('dialog') ?? 'body' });
		}

		const input = this.renderRoot.querySelector('input');
		input.addEventListener('keypress', (event) => {
			if (event.code.toLowerCase() === 'enter') {
				this.closest('form')?.dispatchEvent(new event.constructor('submit', event));
			}
		});

		if (this.type === 'tags') {
			this.#tagify = new Tagify(input, {
				delimiters: ' |,|\n|\r',
				editTags: 1
			});
			this.#tagify.on('change', (event) => {
				try {
					const value = JSON.parse(event.detail.value || '[]');
					this.value = value.map((entry) => { return entry.value; });
				} catch (error) {
					this.value = [];
				}
			});
		}
	}

	render() {
		if (this.type === 'hidden') {
			return html`
				<input
					type=${this.type}
					name=${this.getAttribute('name') || nothing}
					.value=${this.value}
				/>
			`;
		}

		const inputType = this.type === 'password' ? (this.showPassword ? 'text' : 'password') : this.type;
		const hasAdorn = this.#hasPrefix || this.#hasSuffix;
		const input = html`
			<input
				type=${inputType}
				name=${this.getAttribute('name') || nothing}
				class="${classMap({ 'form-control': !hasAdorn, 'form-ghost': hasAdorn, 'password-input': this.type === 'password', 'is-invalid': this.error && !hasAdorn })}"
				placeholder=${this.placeholder || (hasAdorn ? ' ' : '')}
				autocomplete=${this.autocomplete || nothing}
				.value=${this.value}
				?disabled=${this.disabled}
				?readonly=${this.readonly}
				tabindex=${this.readonly ? '-1' : '0'}
				@focus=${this.#onFocus}
				@input=${this.#onInput}
			>
		`;

		return html`
			<div class="mb-7">
				<div class="${classMap({ 'form-floating': !this.noFloating, 'position-relative': this.noFloating })}">
					${!this.noFloating || this.label ? html`
						<label class="${classMap({ 'form-label': this.noFloating })}">
							${this.label}
							${this.tip ? html`<span class="help-inline ms-1" data-bs-toggle="tooltip" data-bs-original-title="${this.tip}"><i class="icon-circle-help"></i></span>` : ''}
						</label>
					` : ''}
					${hasAdorn ? html`
						<div class="form-control form-adorn ${classMap({ 'is-invalid': this.error })}" @click=${() => { this.focus(); }}>
							${this.#hasPrefix ? html`<span class="form-adorn-text"><slot name="prefix" @slotchange=${this.#onSlotChange}></slot></span>` : ''}
							${input}
							${this.#hasSuffix ? html`<span class="form-adorn-text"><slot name="suffix" @slotchange=${this.#onSlotChange}></slot></span>` : ''}
						</div>
					` : input}
					${this.type === 'password' ? html`<button type="button" class="password-toggle" @click=${this.#togglePassword}></button>` : ''}
					<div class="invalid-feedback lh-1 z-1 position-absolute top-100 start-0 end-0 ${classMap({ 'd-block': this.error })}">${this.error || ''}</div>
				</div>
			</div>
		`;
	}

	focus() {
		if (this.readonly) {
			return;
		}
		this.renderRoot.querySelector('input').focus();
	}

	#onFocus(event) {
		if (this.readonly) {
			event.target.blur();
		}
	}

	#onInput(event) {
		this.value = event.target.value || '';
	}

	#togglePassword(event) {
		event.preventDefault();
		this.showPassword = !this.showPassword;
		this.focus();
	}

	#onSlotChange(event) {
		const slot = event.target;
		const hasContent = slot.assignedNodes().length > 0;
		if (slot.name === 'prefix') {
			this.#hasPrefix = hasContent;
		} else if (slot.name === 'suffix') {
			this.#hasSuffix = hasContent;
		}
		this.requestUpdate();
	}
}

customElements.define('u-input', Input);
