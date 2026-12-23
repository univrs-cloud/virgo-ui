import page from 'page';
import copy from 'copy-to-clipboard';
import modulePartial from 'node/modules/folders/partials/index.html';
import folderPartial from 'node/modules/folders/partials/folder.html';
import folderActionsPartial from 'node/modules/folders/partials/folder_actions.html';
import folderDetailsPartial from 'node/modules/folders/partials/folder_details.html';
import folderSnapshotActionsPartial from 'node/modules/folders/partials/folder_snapshot_actions.html';
import filtersPartial from 'node/modules/folders/partials/filters.html';
import replicationNodesPartial from 'node/partials/replication_nodes.html';
import receivedReplicationPartial from 'node/partials/received_replication.html';
import replicationStatusPartial from 'node/partials/replication_status.html';
import replicationProgressPartial from 'node/partials/replication_progress.html';
import foldersImage from 'assets/img/illustrations/folders.svg';
import noResultsImage from 'assets/img/illustrations/no-results.svg';
import snapshotsImage from 'assets/img/illustrations/snapshots.svg';
import * as systemService from 'node/services/system';
import * as folderService from 'node/modules/folders/services/folder';
import * as userService from 'node/modules/folders/services/user';
import * as snapshotService from 'node/snapshots/services/snapshot';
import * as replicationService from 'node/replication/services/replication';
import * as snapshots from 'node/snapshots';
import { filterListByQuery } from 'utils/list_search';
import { getShareAddress } from 'utils/share_address';
import { holdPendingSwitch } from 'utils/pending_switch';
import 'node/replication';

const moduleTemplate = _.template(modulePartial);
const folderTemplate = _.template(folderPartial);
const folderActionsTemplate = _.template(folderActionsPartial);
const folderDetailsTemplate = _.template(folderDetailsPartial);
const folderSnapshotActionsTemplate = _.template(folderSnapshotActionsPartial);
const filtersTemplate = _.template(filtersPartial);
const replicationNodesTemplate = _.template(replicationNodesPartial);
const receivedReplicationTemplate = _.template(receivedReplicationPartial);
const replicationStatusTemplate = _.template(replicationStatusPartial);
const replicationProgressTemplate = _.template(replicationProgressPartial);
document.querySelector('main .modules').insertAdjacentHTML('beforeend', moduleTemplate({ foldersImage, noResultsImage }));
const module = document.querySelector('#folders');
const loading = module.querySelector('.loading');
const createButton = module.querySelector('[data-bs-target="#folder-create"]');
const emptyList = module.querySelector('.empty-list');
const container = module.querySelector('.container-fluid');
const searchInput = module.querySelector('.search');
const listCount = module.querySelector('.list-count');
const filterMenu = module.querySelector('.filter-menu');
const filterCount = module.querySelector('.filter-count');
const table = container.querySelector('.table');
const tableScroll = container.querySelector('.table-scroll');
const noResults = container.querySelector('.no-results');
const details = container.querySelector('.details');
let routeFolderName = null;
let searchTimer;
let searchValue = '';
const filterGroups = [
	{ key: 'state', order: ['enabled', 'disabled'], defaults: ['enabled', 'disabled'] },
	{ key: 'access', order: ['users', 'guests'], defaults: ['users', 'guests'] },
	{ key: 'clients', order: ['connected', 'none'], defaults: ['connected', 'none'] },
	{ key: 'snapshots', order: ['enabled', 'paused', 'disabled'], defaults: ['enabled', 'disabled'] },
	{ key: 'replication', order: ['replicated', 'not-replicated'], defaults: ['replicated', 'not-replicated'] }
];
let filters = folderService.getFilters();
let tableOrder = {
	field: 'name',
	direction: 'asc'
};
let folders = [];
const folderTabs = {};

const search = (event) => {
	clearTimeout(searchTimer);
	searchTimer = setTimeout(() => {
		searchValue = event.target.value;
		const folders = folderService.getFolders();
		const networkInterface = systemService.getDefaultNetworkInterface();
		const jobs = folderService.getJobs();
		render({ folders, networkInterface, jobs });
	}, 300);
};

const toggleFilter = (event) => {
	const option = event.target.closest('button[data-filter-key], button[data-action="reset-filters"]');
	if (!option) {
		return;
	}

	const { filterKey, value, isSingle } = option.dataset;
	if (option.dataset.action === 'reset-filters') {
		filters = _.mapValues(filters, () => { return []; });
	} else if (!value) {
		filters[filterKey] = [];
	} else if (isSingle === 'true') {
		filters[filterKey] = (_.isEqual(filters[filterKey], [value]) ? [] : [value]);
	} else {
		filters[filterKey] = _.xor(filters[filterKey], [value]);
	}
	folderService.setFilters(filters);
	const folders = folderService.getFolders();
	const networkInterface = systemService.getDefaultNetworkInterface();
	const jobs = folderService.getJobs();
	render({ folders, networkInterface, jobs });
};

const filterValue = (folder, key) => {
	if (key === 'access') {
		return (_.isEmpty(folder.validUsers) ? 'guests' : 'users');
	}

	if (key === 'replication') {
		return (folder.isReplicated || _.some(replicationService.getReplications()?.[folder.dataset], { isEnabled: true }) ? 'replicated' : 'not-replicated');
	}

	if (folder.isNotReplicated) {
		return '';
	}

	if (key === 'snapshots') {
		return _.toLower(folder.snapshotPolicy?.mode || 'disabled');
	}

	if (folder.isReplicated) {
		return '';
	}

	if (key === 'state') {
		return (folder.isEnabled ? 'enabled' : 'disabled');
	}

	return (_.isEmpty(folder.clients) ? 'none' : 'connected');
};

const matchesFilters = (folder, exceptKey) => {
	return _.every(filters, (values, key) => {
		return key === exceptKey || _.isEmpty(values) || values.includes(filterValue(folder, key));
	});
};

const renderFilters = (allFolders, searchedFolders) => {
	const groups = _.map(filterGroups, ({ key, order, defaults }) => {
		const present = _.union(defaults, _.map(allFolders, (folder) => { return filterValue(folder, key); }), filters[key]);
		const values = _.intersection(order, present);
		const counts = _.countBy(_.filter(searchedFolders, (folder) => { return matchesFilters(folder, key); }), (folder) => { return filterValue(folder, key); });
		return {
			key,
			selected: filters[key],
			options: _.map(values, (value) => {
				return { value, count: counts[value] || 0, selected: filters[key].includes(value) };
			})
		};
	});

	morphdom(filterMenu, `<div>${filtersTemplate({ groups })}</div>`, { childrenOnly: true });
	filterCount.textContent = _.sumBy(_.values(filters), _.size) || '';
};

const order = (event) => {
	if (_.isNull(event.target.closest('.orderable'))) {
		return;
	}
	
	const cell = event.target.closest('.orderable');
	const field = cell.dataset.field;
	tableOrder.field = field;
	
	// Determine direction: if already sorted, toggle; otherwise use default from data attribute
	if (cell.matches('.asc, .desc')) {
		// Already sorted, toggle direction
		tableOrder.direction = (cell.classList.contains('asc') ? 'desc' : 'asc');
	} else {
		// First time sorting this column, use default direction from data attribute (or 'asc' if not specified)
		tableOrder.direction = cell.dataset.defaultOrder || 'asc';
	}
	
	_.each(table.querySelectorAll('thead th'), (cell) => { cell.classList.remove('asc', 'desc'); });
	cell.classList.add(tableOrder.direction);
	const folders = folderService.getFolders();
	const networkInterface = systemService.getDefaultNetworkInterface();
	const jobs = folderService.getJobs();
	render({ folders, networkInterface, jobs });
};

const expand = (event) => {
	if (event.target.closest('a, .dropdown, u-switch')) {
		return;
	}

	const row = event.target.closest('.item');
	if (_.isNull(row) || row.dataset.isNotReplicated === 'true') {
		return;
	}

	event.preventDefault();
	page(`/folders/${encodeURIComponent(row.dataset.id)}`);
};

const selectTab = (event) => {
	const button = event.target.closest('[data-folder-tab]');
	const name = button?.closest('.item')?.dataset?.id;
	if (!name) {
		return;
	}

	folderTabs[name] = button.dataset.folderTab;
	renderFolderDetails(name);
};

const clearFolderTabs = (name) => {
	_.each(_.keys(folderTabs), (key) => {
		if (_.isUndefined(name) || _.toLower(key) === _.toLower(name)) {
			delete folderTabs[key];
		}
	});
	snapshots.clear((key) => { return (_.isUndefined(name) ? _.startsWith(key, 'folder:') : _.toLower(key) === _.toLower(`folder:${name}`)); });
};

const compress = (event) => {
	if (!event.target.closest('button')?.classList.contains('compress')) {
		return;
	}

	event.preventDefault();
	page('/folders');
};

const copyToClipboard = async (event) => {
	if (event.target.closest('a')?.dataset.action !== 'copy-to-clipboard') {
		return;
	}

	event.preventDefault();
	const button = event.target.closest('a');
	const text = button.nextElementSibling.textContent;
	if (await copy(text)) {
		const tooltip = bootstrap.Tooltip.getInstance(button);
		const originalTitle = button.dataset.bsOriginalTitle;
		tooltip.setContent({ '.tooltip-inner': 'Copied!' });
		setTimeout(() => {
			tooltip.hide();
			tooltip.setContent({ '.tooltip-inner': originalTitle });
		}, 1000);
	}
};

const filterJobsByFolder = (jobs, folder) => {
	return _.filter(jobs, (job) => { return job.data?.config?.comment === folder.comment || job.data?.config?.name === folder.name; });
};

const renderFolderDetails = (name) => {
	if (!name) {
		return;
	}

	const folder = _.find(folders, (entry) => { return _.toLower(entry.name) === _.toLower(name); });
	if (!folder) {
		return;
	}

	if (folder.isNotReplicated) {
		page('/folders');
		return;
	}

	const jobs = filterJobsByFolder(folderService.getJobs(), folder);
	const users = userService.getUsers();
	const accessOn = getShareAddress(systemService.getSystem());
	const networkMaxBytesPerSec = systemService.getDefaultNetworkInterfaceSpeed();
	const snapshotRules = snapshotService.getRules();
	const replicationNodes = replicationService.getReplicationNodes();
	const replicationByDataset = replicationService.getReplications();
	const replicationJobs = replicationService.getReplicationJobs();
	const receivedReplication = _.find(replicationService.getReceivedReplications(), { dataset: folder.dataset, sourceId: folder.replicaOf });
	const isVirtualIpHolder = Boolean(systemService.getSystem()?.virtualIp?.holding);
	const requestedTab = (folderTabs[name] || 'overview');
	const activeTab = (!isVirtualIpHolder && requestedTab === 'protection' ? 'overview' : requestedTab);
	morphdom(
		details,
		`<div>${folderDetailsTemplate({ folder, users, jobs, accessOn, networkMaxBytesPerSec, snapshotRules, replicationNodes, replicationByDataset, replicationJobs, receivedReplication, system: systemService.getSystem(), isVirtualIpHolder, activeTab, folderActionsTemplate, snapshotsImage, folderSnapshotActionsTemplate, replicationNodesTemplate, receivedReplicationTemplate, renderSnapshots: snapshots.render, prettyBytes, moment })}</div>`,
		{ childrenOnly: true, onBeforeElUpdated: holdPendingSwitch(_.concat(jobs, replicationJobs)) }
	);
};

const hideFolderDetails = () => {
	details.classList.remove('d-block');
	details.innerHTML = '';
};

const renderCreateButton = (state) => {
	createButton.classList.toggle('d-none', !state.isVirtualIpHolder);
};

const render = (state) => {
	if (_.isNull(state.folders)) {
		return;
	}

	folders = state.folders;
	folders = filterListByQuery(folders, searchValue, ['name', 'path', 'comment', 'validUsers']);
	renderFilters(state.folders, folders);
	folders = _.filter(folders, (folder) => { return matchesFilters(folder); });
	const total = _.size(state.folders);
	const noun = (total === 1 ? 'folder' : 'folders');
	listCount.textContent = (_.trim(searchValue) || _.some(filters, _.size) ? `${_.size(folders)} of ${total} ${noun}` : `${total} ${noun}`);
	folders = _.orderBy(folders,
		[
			(folder) => {
				const value = _.get(folder, tableOrder.field);
				return typeof value === 'number' ? value : String(value ?? '').toLowerCase();
			}
		],
		[tableOrder.direction]
	);
	const isVirtualIpHolder = Boolean(systemService.getSystem()?.virtualIp?.holding);
	const replicationNodes = replicationService.getReplicationNodes();
	const replicationByDataset = replicationService.getReplications();
	const rows = _.join(_.map(folders, (folder) => {
		const jobs = filterJobsByFolder(state.jobs, folder);
		return folderTemplate({ folder, jobs, isVirtualIpHolder, replicationNodes, replications: replicationByDataset?.[folder.dataset], folderActionsTemplate, replicationStatusTemplate, replicationProgressTemplate, prettyBytes });
	}), '');
	
	morphdom(
		table.querySelector('tbody'),
		`<tbody>${rows}</tbody>`,
		{
			childrenOnly: true,
			onBeforeElUpdated: holdPendingSwitch(state.jobs)
		}
	);

	if (routeFolderName && !_.some(state.folders, (folder) => { return _.toLower(folder.name) === _.toLower(routeFolderName); })) {
		page('/folders');
	}

	const detailsFolderName = routeFolderName || container.querySelector('.details .item')?.dataset.id;
	if (detailsFolderName) {
		renderFolderDetails(detailsFolderName);
	}

	const isEmpty = _.isEmpty(state.folders);
	const hasNoMatch = (!isEmpty && _.isEmpty(folders));
	tableScroll.classList.toggle('d-none', hasNoMatch);
	noResults.classList.toggle('d-none', !hasNoMatch);
	loading.classList.add('d-none');
	emptyList.classList.toggle('d-none', !isEmpty);
	container.classList.toggle('d-none', isEmpty);
};

const handleRoute = (ctx) => {
	const name = ctx?.params?.folderName;
	routeFolderName = (_.isEmpty(name) ? null : name);
	if (_.isEmpty(name)) {
		clearFolderTabs();
		hideFolderDetails();
		return;
	}

	clearFolderTabs(name);
	renderFolderDetails(name);
	details.classList.add('d-block');
};

module.onRoute = handleRoute;
module.addEventListener('click', compress);
module.addEventListener('click', selectTab);
searchInput.addEventListener('input', search);
filterMenu.addEventListener('click', toggleFilter);
table.querySelector('thead').addEventListener('click', order);
table.querySelector('tbody').addEventListener('click', expand);
container.addEventListener('click', copyToClipboard);

folderService.subscribe([render, renderCreateButton]);

import('node/modules/folders/folder_create');
import('node/modules/folders/folder_update');
import('node/modules/folders/folder_toggle');
import('node/modules/folders/folder_delete');
import('node/modules/folders/folder_snapshots');
