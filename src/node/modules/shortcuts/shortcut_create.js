import shortcutModalPartial from 'node/modules/shortcuts/partials/modals/shortcut_create.html';
import * as shortcutService from 'node/modules/shortcuts/services/shortcut';
import * as systemService from 'node/services/system';
import * as iconPicker from 'node/modules/shortcuts/services/icon_picker';

document.querySelector('body').insertAdjacentHTML('beforeend', shortcutModalPartial);

const modal = document.querySelector('#shortcut-create');
const form = modal.querySelector('u-form');
const defaultIconSrc = iconPicker.DEFAULT_ICON;
const defaultIconUrl = new URL(defaultIconSrc, window.location.origin).href;
const useProxyCheckbox = form.querySelector('.use-proxy');
const urlContainer = form.querySelector('.url-container');
const proxyContainer = form.querySelector('.proxy-container');
const domainSuffix = form.querySelector('.domain-suffix');
const iconBox = modal.querySelector('.shortcut-icon-box');
const iconPopoverContent = modal.querySelector('.shortcut-icon-popover-content');
let iconPopoverOutsideClick = null;

new bootstrap.Popover(iconBox, {
	placement: 'left-start',
	fallbackPlacements: ['left-start'],
	title: '',
	content: iconPopoverContent.innerHTML,
	html: true,
	container: iconBox,
	sanitize: false,
	offset: [0, 0],
	trigger: 'manual'
});

iconPicker.initIconSearch(iconBox, iconPopoverContent, {
	getIconImgEl: () => form.querySelector('.shortcut-icon-img'),
	getIconInputEl: () => form.querySelector('.shortcut-icon'),
	onSelect: () => { bootstrap.Popover.getInstance(iconBox)?.hide(); }
});

const getDomainName = () => {
	return systemService.getDomainName();
};

const validateOwner = (hostname) => {
	const domainName = _.toLower(getDomainName());
	const nodeName = _.toLower(systemService.getSystem()?.osInfo?.hostname);
	const host = _.toLower(hostname);
	const label = (_.endsWith(host, `.${domainName}`) ? _.last(_.split(host.slice(0, -(domainName.length + 1)), '.')) : null);
	const owner = (_.includes(systemService.getNodeNames(), label) ? label : null);
	if (owner && owner !== nodeName) {
		return `This address belongs to ${owner}, create the shortcut there`;
	}

	if (!owner && !systemService.getSystem()?.virtualIp?.holding) {
		return `On this node the address must end in .${nodeName}.${domainName}`;
	}

	return true;
};

const validateUrlOwner = (value) => {
	try {
		return validateOwner(new URL(value).hostname);
	} catch (error) {
		return validateOwner('');
	}
};

const initDomainSuffix = () => {
	domainSuffix.textContent = `.${getDomainName()}`;
};

const toggleProxyMode = (useProxy) => {
	if (useProxy) {
		urlContainer.classList.add('d-none');
		proxyContainer.classList.remove('d-none');
	} else {
		urlContainer.classList.remove('d-none');
		proxyContainer.classList.add('d-none');
	}
	updateValidation(useProxy);
};

const isSubdomainUnique = (subdomain) => {
	const shortcuts = shortcutService.getShortcuts();
	const existingSubdomain = _.find(shortcuts, (shortcut) => {
		return shortcut.traefik?.subdomain === subdomain;
	});
	return !existingSubdomain;
};

const updateValidation = (useProxy) => {
	if (useProxy) {
		form.validation = [
			{
				selector: '.title',
				rules: {
					isEmpty: `Can't be empty`
				}
			},
			{
				selector: '.subdomain',
				rules: {
					isEmpty: `Can't be empty`,
					custom: {
						validate: (value) => {
							if (_.includes(systemService.getNodeNames(), _.toLower(value))) {
								return `That's a node's name, choose another subdomain`;
							}

							const ownerError = validateOwner(`${value}.${getDomainName()}`);
							if (ownerError !== true) {
								return ownerError;
							}

							return isSubdomainUnique(value);
						},
						message: `This subdomain is already in use`
					}
				}
			},
			{
				selector: '.backend-url',
				rules: {
					isEmpty: `Can't be empty`
				}
			}
		];
	} else {
		form.validation = [
			{
				selector: '.title',
				rules: {
					isEmpty: `Can't be empty`
				}
			},
			{
				selector: '.url',
				rules: {
					isEmpty: `Can't be empty`,
					custom: validateUrlOwner
				}
			}
		];
	}
};

const createShortcut = (event) => {
	_.each(form.querySelectorAll('.dialog-footer u-button'), (button) => { button.disabled = true; });
	let data = form.getData();
	const useProxy = (data.useProxy === 'true');
	
	if (useProxy) {
		data.url = `https://${data.subdomain}.${getDomainName()}`;
		data.traefik = {
			subdomain: data.subdomain,
			backendUrl: data.backendUrl,
			isAuthRequired: data.requireAuth === true || data.requireAuth === 'true'
		};
	} else {
		data.traefik = null;
	}
	
	delete data.useProxy;
	delete data.subdomain;
	delete data.backendUrl;
	delete data.requireAuth;
	
	shortcutService.createShortcut(data);
	bootstrap.Dialog.getInstance(modal)?.hide();
};

const restore = (event) => {
	form.reset();
	form.querySelector('.shortcut-icon-img').src = defaultIconSrc;
	form.querySelector('.shortcut-icon').value = defaultIconUrl;
	toggleProxyMode(false);
};

initDomainSuffix();
form.querySelector('.shortcut-icon').value = defaultIconUrl;
updateValidation(false);

iconBox.addEventListener('click', (event) => {
	const popover = bootstrap.Popover.getInstance(iconBox);
	if (popover?.tip?.contains(event.target)) {
		return;
	}

	event.preventDefault();
	popover?.toggle();
});
modal.addEventListener('focusin', (event) => {
	if (iconBox.contains(event.target)) {
		return;
	}

	bootstrap.Popover.getInstance(iconBox)?.hide();
});
iconBox.addEventListener('shown.bs.popover', (event) => {
	const popover = bootstrap.Popover.getInstance(iconBox);
	const tip = popover?.tip;
	tip?.querySelector('.shortcut-icon-search')?.focus();
	iconPopoverOutsideClick = (event) => {
		if (tip && !tip.contains(event.target) && !iconBox.contains(event.target)) {
			popover?.hide();
			document.removeEventListener('click', iconPopoverOutsideClick);
			iconPopoverOutsideClick = null;
		}
	};
	setTimeout(() => { document.addEventListener('click', iconPopoverOutsideClick); }, 0);
});
iconBox.addEventListener('hide.bs.popover', (event) => {
	const popover = bootstrap.Popover.getInstance(iconBox);
	if (popover?.tip?.contains(document.activeElement)) {
		iconBox.focus();
	}
	if (iconPopoverOutsideClick) {
		document.removeEventListener('click', iconPopoverOutsideClick);
		iconPopoverOutsideClick = null;
	}
});
useProxyCheckbox.addEventListener('checked-changed', (event) => {
	toggleProxyMode(event.target.checked);
});
form.addEventListener('valid', createShortcut);
modal.addEventListener('hidden.bs.dialog', restore);
