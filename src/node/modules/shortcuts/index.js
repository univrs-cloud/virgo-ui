import modulePartial from 'node/modules/shortcuts/partials/index.html';
import shortcutPartial from 'node/modules/shortcuts/partials/shortcut.html';
import shortcutsImage from 'assets/img/illustrations/shortcuts.svg';
import noResultsImage from 'assets/img/illustrations/no-results.svg';
import * as shortcutService from 'node/modules/shortcuts/services/shortcut';
import { filterListByQuery } from 'utils/list_search';

const moduleTemplate = _.template(modulePartial);
const shortcutTemplate = _.template(shortcutPartial);
document.querySelector('main .modules').insertAdjacentHTML('beforeend', moduleTemplate({ shortcutsImage, noResultsImage }));
const module = document.querySelector('#shortcuts');
const loading = module.querySelector('.loading');
const createButton = module.querySelector('[data-bs-target="#shortcut-create"]');
const emptyList = module.querySelector('.empty-list');
const container = module.querySelector('.container-fluid');
const searchInput = module.querySelector('.search');
const listCount = module.querySelector('.list-count');
const table = container.querySelector('.table');
const tableScroll = container.querySelector('.table-scroll');
const noResults = container.querySelector('.no-results');
let searchTimer;
let searchValue = '';
let tableOrder = {
	field: 'title',
	direction: 'asc'
};

const search = (event) => {
	clearTimeout(searchTimer);
	searchTimer = setTimeout(() => {
		searchValue = event.target.value;
		const shortcuts = shortcutService.getShortcuts();
		const jobs = shortcutService.getJobs();
		render({ shortcuts, jobs });
	}, 300);
};

const order = (event) => {
	if (_.isNull(event.target.closest('.orderable'))) {
		return;
	}
	
	const cell = event.target.closest('.orderable');
	tableOrder.field = cell.dataset.field;
	tableOrder.direction = (cell.classList.contains('asc') ? 'desc' : 'asc');
	_.each(table.querySelectorAll('thead th'), (cell) => { cell.classList.remove('asc', 'desc'); });
	cell.classList.add(tableOrder.direction);
	const shortcuts = shortcutService.getShortcuts();
	const jobs = shortcutService.getJobs();
	render({ shortcuts, jobs });
};

const renderCreateButton = (state) => {
	createButton.classList.toggle('d-none', !state.isVirtualIpHolder);
};

const render = (state) => {
	if (_.isNull(state.shortcuts)) {
		return;
	}
	
	let shortcuts = state.shortcuts;
	shortcuts = filterListByQuery(shortcuts, searchValue, ['title', 'name', 'url', 'icon', 'category']);
	const total = _.size(state.shortcuts);
	const noun = (total === 1 ? 'shortcut' : 'shortcuts');
	listCount.textContent = (_.trim(searchValue) ? `${_.size(shortcuts)} of ${total} ${noun}` : `${total} ${noun}`);
	shortcuts = _.orderBy(shortcuts,
		[
			(shortcut) => {
				const value = _.get(shortcut, tableOrder.field);
				return typeof value === 'number' ? value : String(value ?? '').toLowerCase();
			}
		],
		[tableOrder.direction]
	);
	const isVirtualIpHolder = Boolean(shortcutService.getSystem()?.virtualIp?.holding);
	const rows = _.join(_.map(shortcuts, (shortcut) => {
		const jobs = _.filter(state.jobs, (job) => { return job.data?.config?.title === shortcut.title; });
		return shortcutTemplate({ shortcut, jobs, isVirtualIpHolder, prettyBytes });
	}), '');
	
	morphdom(
		table.querySelector('tbody'),
		`<tbody>${rows}</tbody>`,
		{
			childrenOnly: true,
			onBeforeElUpdated: (fromEl, toEl) => {
				if (!fromEl.classList.contains('proxy-switch') || !fromEl.dataset.pending) {
					return;
				}

				const name = fromEl.closest('.item').dataset.name;
				const job = _.find(state.jobs, (job) => { return job.name === 'shortcut:toggle' && job.data?.config?.name === name; });
				if (job?.progress?.state === 'failed') {
					delete fromEl.dataset.pending;
					fromEl.checked = !fromEl.checked;
					fromEl.disabled = false;
					return false;
				}

				if (!job && toEl.hasAttribute('checked') === fromEl.checked) {
					delete fromEl.dataset.pending;
					return;
				}

				fromEl.disabled = toEl.hasAttribute('disabled');
				return false;
			}
		}
	);

	const isEmpty = _.isEmpty(state.shortcuts);
	const hasNoMatch = (!isEmpty && _.isEmpty(shortcuts));
	tableScroll.classList.toggle('d-none', hasNoMatch);
	noResults.classList.toggle('d-none', !hasNoMatch);
	loading.classList.add('d-none');
	emptyList.classList.toggle('d-none', !isEmpty);
	container.classList.toggle('d-none', isEmpty);
};

searchInput.addEventListener('input', search);
table.querySelector('thead').addEventListener('click', order);

shortcutService.subscribe([render, renderCreateButton]);

import('node/modules/shortcuts/shortcut_create');
import('node/modules/shortcuts/shortcut_update');
import('node/modules/shortcuts/shortcut_toggle');
import('node/modules/shortcuts/shortcut_delete');
