import page from 'page';
import copy from 'copy-to-clipboard';
import modulePartial from 'node/modules/time_capsule/partials/index.html';
import backupDiskPartial from 'node/modules/time_capsule/partials/backup_disk.html';
import backupDiskActionsPartial from 'node/modules/time_capsule/partials/backup_disk_actions.html';
import backupDiskDetailsPartial from 'node/modules/time_capsule/partials/backup_disk_details.html';
import backupDiskSnapshotActionsPartial from 'node/modules/time_capsule/partials/backup_disk_snapshot_actions.html';
import filtersPartial from 'node/modules/time_capsule/partials/filters.html';
import replicationNodesPartial from 'node/partials/replication_nodes.html';
import receivedReplicationPartial from 'node/partials/received_replication.html';
import replicationStatusPartial from 'node/partials/replication_status.html';
import replicationProgressPartial from 'node/partials/replication_progress.html';
import backupDisksImage from 'assets/img/illustrations/backup-disks.svg';
import noResultsImage from 'assets/img/illustrations/no-results.svg';
import snapshotsImage from 'assets/img/illustrations/snapshots.svg';
import * as systemService from 'node/services/system';
import * as backupDiskService from 'node/modules/time_capsule/services/backup_disk';
import * as userService from 'node/modules/time_capsule/services/user';
import * as snapshotService from 'node/snapshots/services/snapshot';
import * as replicationService from 'node/replication/services/replication';
import * as snapshots from 'node/snapshots';
import { filterListByQuery } from 'utils/list_search';
import { getShareAddress } from 'utils/share_address';
import { holdPendingSwitch } from 'utils/pending_switch';
import 'node/replication';

const moduleTemplate = _.template(modulePartial);
const backupDiskTemplate = _.template(backupDiskPartial);
const backupDiskActionsTemplate = _.template(backupDiskActionsPartial);
const backupDiskDetailsTemplate = _.template(backupDiskDetailsPartial);
const backupDiskSnapshotActionsTemplate = _.template(backupDiskSnapshotActionsPartial);
const filtersTemplate = _.template(filtersPartial);
const replicationNodesTemplate = _.template(replicationNodesPartial);
const receivedReplicationTemplate = _.template(receivedReplicationPartial);
const replicationStatusTemplate = _.template(replicationStatusPartial);
const replicationProgressTemplate = _.template(replicationProgressPartial);
document.querySelector('main .modules').insertAdjacentHTML('beforeend', moduleTemplate({ backupDisksImage, noResultsImage }));
const module = document.querySelector('#time-capsule');
const loading = module.querySelector('.loading');
const createButton = module.querySelector('[data-bs-target="#backup-disk-create"]');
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
let routeBackupDiskName = null;
let searchTimer;
let searchValue = '';
const filterGroups = [
	{ key: 'state', order: ['enabled', 'disabled'], defaults: ['enabled', 'disabled'] },
	{ key: 'clients', order: ['connected', 'none'], defaults: ['connected', 'none'] },
	{ key: 'snapshots', order: ['enabled', 'paused', 'disabled'], defaults: ['enabled', 'disabled'] },
	{ key: 'replication', order: ['replicated', 'not-replicated'], defaults: ['replicated', 'not-replicated'] }
];
let filters = backupDiskService.getFilters();
let tableOrder = {
	field: 'name',
	direction: 'asc'
};
let backupDisks = [];
const backupDiskTabs = {};

const search = (event) => {
	clearTimeout(searchTimer);
	searchTimer = setTimeout(() => {
		searchValue = event.target.value;
		const backupDisks = backupDiskService.getBackupDisks();
		const networkInterface = systemService.getDefaultNetworkInterface();
		const jobs = backupDiskService.getJobs();
		render({ backupDisks, networkInterface, jobs });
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
	backupDiskService.setFilters(filters);
	const backupDisks = backupDiskService.getBackupDisks();
	const networkInterface = systemService.getDefaultNetworkInterface();
	const jobs = backupDiskService.getJobs();
	render({ backupDisks, networkInterface, jobs });
};

const filterValue = (backupDisk, key) => {
	if (key === 'replication') {
		return (backupDisk.isReplicated || _.some(replicationService.getReplications()?.[backupDisk.dataset], { isEnabled: true }) ? 'replicated' : 'not-replicated');
	}

	if (backupDisk.isNotReplicated) {
		return '';
	}

	if (key === 'snapshots') {
		return _.toLower(backupDisk.snapshotPolicy?.mode || 'disabled');
	}

	if (backupDisk.isReplicated) {
		return '';
	}

	if (key === 'state') {
		return (backupDisk.isEnabled ? 'enabled' : 'disabled');
	}

	return (_.isEmpty(backupDisk.clients) ? 'none' : 'connected');
};

const matchesFilters = (backupDisk, exceptKey) => {
	return _.every(filters, (values, key) => {
		return key === exceptKey || _.isEmpty(values) || values.includes(filterValue(backupDisk, key));
	});
};

const renderFilters = (allBackupDisks, searchedBackupDisks) => {
	const groups = _.map(filterGroups, ({ key, order, defaults }) => {
		const present = _.union(defaults, _.map(allBackupDisks, (backupDisk) => { return filterValue(backupDisk, key); }), filters[key]);
		const values = _.intersection(order, present);
		const counts = _.countBy(_.filter(searchedBackupDisks, (backupDisk) => { return matchesFilters(backupDisk, key); }), (backupDisk) => { return filterValue(backupDisk, key); });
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
	const backupDisks = backupDiskService.getBackupDisks();
	const networkInterface = systemService.getDefaultNetworkInterface();
	const jobs = backupDiskService.getJobs();
	render({ backupDisks, networkInterface, jobs });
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
	page(`/time-capsule/${encodeURIComponent(row.dataset.id)}`);
};

const selectTab = (event) => {
	const button = event.target.closest('[data-backup-disk-tab]');
	const name = button?.closest('.item')?.dataset?.id;
	if (!name) {
		return;
	}

	backupDiskTabs[name] = button.dataset.backupDiskTab;
	renderBackupDiskDetails(name);
};

const clearBackupDiskTabs = (name) => {
	_.each(_.keys(backupDiskTabs), (key) => {
		if (_.isUndefined(name) || _.toLower(key) === _.toLower(name)) {
			delete backupDiskTabs[key];
		}
	});
	snapshots.clear((key) => { return (_.isUndefined(name) ? _.startsWith(key, 'backupDisk:') : _.toLower(key) === _.toLower(`backupDisk:${name}`)); });
};

const compress = (event) => {
	if (!event.target.closest('button')?.classList.contains('compress')) {
		return;
	}

	event.preventDefault();
	page('/time-capsule');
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

const filterJobsByBackupDisk = (jobs, backupDisk) => {
	return _.filter(jobs, (job) => { return job.data?.config?.comment === backupDisk.comment || job.data?.config?.name === backupDisk.name; });
};

const renderBackupDiskDetails = (name) => {
	if (!name) {
		return;
	}

	const backupDisk = _.find(backupDisks, (entry) => { return _.toLower(entry.name) === _.toLower(name); });
	if (!backupDisk) {
		return;
	}

	if (backupDisk.isNotReplicated) {
		page('/time-capsule');
		return;
	}

	const jobs = filterJobsByBackupDisk(backupDiskService.getJobs(), backupDisk);
	const users = userService.getUsers();
	const accessOn = getShareAddress(systemService.getSystem());
	const networkMaxBytesPerSec = systemService.getDefaultNetworkInterfaceSpeed();
	const snapshotRules = snapshotService.getRules();
	const replicationNodes = replicationService.getReplicationNodes();
	const replicationByDataset = replicationService.getReplications();
	const replicationJobs = replicationService.getReplicationJobs();
	const receivedReplication = _.find(replicationService.getReceivedReplications(), { dataset: backupDisk.dataset, sourceId: backupDisk.replicaOf });
	const isVirtualIpHolder = Boolean(systemService.getSystem()?.virtualIp?.holding);
	const requestedTab = (backupDiskTabs[name] || 'overview');
	const activeTab = ((requestedTab === 'backups' && _.isEmpty(backupDisk.backups)) || (requestedTab === 'protection' && !isVirtualIpHolder) ? 'overview' : requestedTab);
	morphdom(
		details,
		`<div>${backupDiskDetailsTemplate({ backupDisk, users, jobs, accessOn, networkMaxBytesPerSec, snapshotRules, replicationNodes, replicationByDataset, replicationJobs, receivedReplication, system: systemService.getSystem(), isVirtualIpHolder, activeTab, backupDiskActionsTemplate, snapshotsImage, backupDiskSnapshotActionsTemplate, replicationNodesTemplate, receivedReplicationTemplate, renderSnapshots: snapshots.render, prettyBytes, moment })}</div>`,
		{ childrenOnly: true, onBeforeElUpdated: holdPendingSwitch(_.concat(jobs, replicationJobs)) }
	);
};

const hideBackupDiskDetails = () => {
	details.classList.remove('d-block');
	details.innerHTML = '';
};

const renderCreateButton = (state) => {
	createButton.classList.toggle('d-none', !state.isVirtualIpHolder);
};

const render = (state) => {
	if (_.isNull(state.backupDisks)) {
		return;
	}

	backupDisks = state.backupDisks;
	backupDisks = filterListByQuery(backupDisks, searchValue, ['name', 'path', 'comment', 'validUsers']);
	renderFilters(state.backupDisks, backupDisks);
	backupDisks = _.filter(backupDisks, (backupDisk) => { return matchesFilters(backupDisk); });
	const total = _.size(state.backupDisks);
	const noun = (total === 1 ? 'backup disk' : 'backup disks');
	listCount.textContent = (_.trim(searchValue) || _.some(filters, _.size) ? `${_.size(backupDisks)} of ${total} ${noun}` : `${total} ${noun}`);
	backupDisks = _.orderBy(backupDisks,
		[
			(backupDisk) => {
				const value = (tableOrder.field === 'backups' ? _.sumBy(backupDisk.backups, (machine) => { return _.size(machine.snapshots || []); }) : _.get(backupDisk, tableOrder.field));
				return typeof value === 'number' ? value : String(value ?? '').toLowerCase();
			}
		],
		[tableOrder.direction]
	);
	const isVirtualIpHolder = Boolean(systemService.getSystem()?.virtualIp?.holding);
	const replicationNodes = replicationService.getReplicationNodes();
	const replicationByDataset = replicationService.getReplications();
	const rows = _.join(_.map(backupDisks, (backupDisk) => {
		const jobs = filterJobsByBackupDisk(state.jobs, backupDisk);
		return backupDiskTemplate({ backupDisk, jobs, isVirtualIpHolder, replicationNodes, replications: replicationByDataset?.[backupDisk.dataset], backupDiskActionsTemplate, replicationStatusTemplate, replicationProgressTemplate, prettyBytes, moment });
	}), '');
	
	morphdom(
		table.querySelector('tbody'),
		`<tbody>${rows}</tbody>`,
		{
			childrenOnly: true,
			onBeforeElUpdated: holdPendingSwitch(state.jobs)
		}
	);

	if (routeBackupDiskName && !_.some(state.backupDisks, (backupDisk) => { return _.toLower(backupDisk.name) === _.toLower(routeBackupDiskName); })) {
		page('/time-capsule');
	}

	const detailsBackupDiskName = routeBackupDiskName || container.querySelector('.details .item')?.dataset.id;
	if (detailsBackupDiskName) {
		renderBackupDiskDetails(detailsBackupDiskName);
	}

	const isEmpty = _.isEmpty(state.backupDisks);
	const hasNoMatch = (!isEmpty && _.isEmpty(backupDisks));
	tableScroll.classList.toggle('d-none', hasNoMatch);
	noResults.classList.toggle('d-none', !hasNoMatch);
	loading.classList.add('d-none');
	emptyList.classList.toggle('d-none', !isEmpty);
	container.classList.toggle('d-none', isEmpty);
};

const handleRoute = (ctx) => {
	const name = ctx?.params?.backupDiskName;
	routeBackupDiskName = (_.isEmpty(name) ? null : name);
	if (_.isEmpty(name)) {
		clearBackupDiskTabs();
		hideBackupDiskDetails();
		return;
	}

	clearBackupDiskTabs(name);
	renderBackupDiskDetails(name);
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

backupDiskService.subscribe([render, renderCreateButton]);

import('node/modules/time_capsule/backup_disk_create');
import('node/modules/time_capsule/backup_disk_update');
import('node/modules/time_capsule/backup_disk_toggle');
import('node/modules/time_capsule/backup_disk_delete');
import('node/modules/time_capsule/backup_disk_snapshots');
