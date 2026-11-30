import bansPartial from 'node/modules/dashboard/partials/bans.html';
import bansModalPartial from 'node/modules/dashboard/partials/modals/bans.html';
import bansContentPartial from 'node/modules/dashboard/partials/modals/bans_content.html';
import * as banService from 'node/modules/dashboard/services/ban';
import { banReason } from 'utils/ban_reason';

const bansTemplate = _.template(bansPartial);
const bansContentTemplate = _.template(bansContentPartial);
document.querySelector('body').insertAdjacentHTML('beforeend', bansModalPartial);

const container = document.querySelector('#bans');
const modal = document.querySelector('#bans-list');
let latest = { bans: null, jobs: [] };

const render = (state) => {
	latest = state;
	morphdom(container, bansTemplate({ bans: state.bans, sources: state.sources }));
	morphdom(modal.querySelector('.dialog-body'), bansContentTemplate({ bans: state.bans, jobs: state.jobs, moment, banReason }));
};

const open = (event) => {
	if (!event.target.closest('.card')) {
		return;
	}

	bootstrap.Dialog.getOrCreateInstance(modal).show();
};

const unban = async (event) => {
	const button = event.target.closest('.unban');
	if (!button) {
		return;
	}

	event.preventDefault();
	const row = button.closest('.item');
	const { source, jail, address } = row.dataset;
	const ban = _.find(latest.bans, (ban) => { return ban.source === source && (ban.jail || '') === jail && ban.address === address; });
	if (!ban) {
		return;
	}

	if (!await confirm(`Are you sure you want to unblock ${address}?`, { buttons: [{ text: 'Yes, unblock', class: 'btn-solid theme-danger' }] })) {
		return;
	}

	banService.unban(ban);
};

container.addEventListener('click', open);
modal.addEventListener('click', unban);
banService.subscribe([render]);
