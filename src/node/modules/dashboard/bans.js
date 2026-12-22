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
let filter = '';

const render = (state) => {
	latest = state;
	morphdom(container, bansTemplate({ bans: state.bans, sources: state.sources }));
	morphdom(modal.querySelector('.dialog-content'), bansContentTemplate({ bans: state.bans, jobs: state.jobs, filter, moment, banReason }), {
		onBeforeNodeDiscarded: (node) => {
			return !node.classList?.contains('scrollbar');
		}
	});
	modal.querySelector('.dialog-body')?.dispatchEvent(new Event('scroll'));
};

const open = (event) => {
	if (!event.target.closest('.card')) {
		return;
	}

	bootstrap.Dialog.getOrCreateInstance(modal).show();
};

const select = (event) => {
	const button = event.target.closest('button[data-filter]');
	if (!button) {
		return;
	}

	filter = button.dataset.filter;
	render(latest);
};

const restore = () => {
	filter = '';
	render(latest);
};

const unban = async (event) => {
	const button = event.target.closest('.unban');
	if (!button) {
		return;
	}

	event.preventDefault();
	const { address } = button.closest('.item').dataset;
	const bans = _.filter(latest.bans, { address });
	if (_.isEmpty(bans)) {
		return;
	}

	if (!await confirm(`Are you sure you want to unblock ${_.escape(address)}?`, { buttons: [{ text: 'Yes, unblock', class: 'btn-solid theme-danger' }] })) {
		return;
	}

	_.each(bans, banService.unban);
};

container.addEventListener('click', open);
modal.addEventListener('click', select);
modal.addEventListener('click', unban);
modal.addEventListener('hidden.bs.dialog', restore);
banService.subscribe([render]);
