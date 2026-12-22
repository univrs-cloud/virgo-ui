import * as powerService from 'node/services/power';
import * as systemService from 'node/services/system';

const module = document.querySelector('#settings');

const reboot = async (event) => {
	if (event.target.dataset.action !== 'reboot') {
		return;
	}
	
	if (event.target.disabled) {
		return;
	}

	event.preventDefault();
	if (!await confirm(`Are you sure you want to reboot <strong>${_.escape(systemService.getFQDN())}</strong>?`, { buttons: [{ text: 'Reboot', class: 'btn-solid theme-danger' }] })) {
		return;
	}

	event.target.disabled = true;
	powerService.reboot();
};

const shutdown = async (event) => {
	if (event.target.dataset.action !== 'shut-down') {
		return;
	}

	if (event.target.disabled) {
		return;
	}

	event.preventDefault();
	if (!await confirm(`Are you sure you want to shut down <strong>${_.escape(systemService.getFQDN())}</strong>?`, { buttons: [{ text: 'Shutdown', class: 'btn-solid theme-danger' }] })) {
		return;
	}
	
	event.target.disabled = true;
	powerService.shutDown();
};

module.addEventListener('click', reboot);
module.addEventListener('click', shutdown);
