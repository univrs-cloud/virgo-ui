import modulePartial from 'fleet/sites/partials/index.html';
import sitesPartial from 'fleet/sites/partials/sites.html';
import nodePartial from 'fleet/sites/partials/node.html';
import badgesPartial from 'fleet/sites/partials/node_badges.html';
import storagePartial from 'fleet/sites/partials/node_storage.html';
import menuPartial from 'fleet/sites/partials/node_menu.html';
import filtersPartial from 'fleet/sites/partials/filters.html';
import sitesImage from 'assets/img/illustrations/sites.svg';
import noResultsImage from 'assets/img/illustrations/no-results.svg';
import * as nodeService from 'fleet/sites/services/node';
import { filterListByQuery } from 'utils/list_search';

const moduleTemplate = _.template(modulePartial);
const sitesTemplate = _.template(sitesPartial);
const nodeTemplate = _.template(nodePartial);
const badgesTemplate = _.template(badgesPartial);
const storageTemplate = _.template(storagePartial);
const menuTemplate = _.template(menuPartial);
const filtersTemplate = _.template(filtersPartial);
document.querySelector('main .modules').insertAdjacentHTML('beforeend', moduleTemplate());
const module = document.querySelector('#sites');
const loading = module.querySelector('.loading');
const container = module.querySelector('.container-fluid');
const desktopQuery = window.matchMedia('(min-width: 768px)');
const filterOptions = {
	status: ['online', 'offline'],
	access: ['owner', 'invited']
};
let searchTimer;
let searchValue = '';
let filters = nodeService.getFilters();

const hasCluster = (node) => {
	return _.split(node.domainName || '', '.').length >= 3;
};

const searchNodes = (nodes) => {
	const keys = ['name', { name: 'cluster', getFn: (node) => { return (hasCluster(node) ? node.domainName : ''); } }];
	return _.intersection(nodes, filterListByQuery(nodes, searchValue, keys));
};

const filterValue = (node, key) => {
	if (key === 'status') {
		return (node.online ? 'online' : 'offline');
	}

	return (node.isOwner ? 'owner' : 'invited');
};

const matchesFilters = (node, exceptKey) => {
	return _.every(filters, (values, key) => {
		return key === exceptKey || _.isEmpty(values) || values.includes(filterValue(node, key));
	});
};

const getFilterGroups = (searchedNodes) => {
	return _.map(filterOptions, (values, key) => {
		const counts = _.countBy(_.filter(searchedNodes, (node) => { return matchesFilters(node, key); }), (node) => { return filterValue(node, key); });
		return {
			key,
			options: _.map(values, (value) => {
				return { value, count: counts[value] || 0, selected: filters[key].includes(value) };
			})
		};
	});
};

const render = (state) => {
	if (_.isNull(state.nodes)) {
		return;
	}

	const searchedNodes = searchNodes(state.nodes);
	const matchingNodes = _.filter(searchedNodes, (node) => { return matchesFilters(node); });
	const filterGroups = getFilterGroups(searchedNodes);
	const selectedCount = _.sumBy(_.values(filters), _.size);
	morphdom(
		container,
		`<div>${sitesTemplate({ nodes: state.nodes, matchingNodes, searchValue, filterGroups, selectedCount, hasCluster, view: (desktopQuery.matches ? nodeService.getView() : 'cards'), nodeTemplate, badgesTemplate, storageTemplate, menuTemplate, filtersTemplate, sitesImage, noResultsImage, moment, prettyBytes })}</div>`,
		{
			childrenOnly: true,
			onBeforeElUpdated: (fromEl) => {
				return !fromEl.classList.contains('search');
			}
		}
	);

	loading.classList.add('d-none');
	container.classList.remove('d-none');
};

const search = (event) => {
	if (!event.target.closest('.search')) {
		return;
	}

	clearTimeout(searchTimer);
	searchTimer = setTimeout(() => {
		searchValue = event.target.value;
		render({ nodes: nodeService.getNodes() });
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
	nodeService.setFilters(filters);
	render({ nodes: nodeService.getNodes() });
};

const switchView = (event) => {
	const button = event.target.closest('button[data-view]');
	if (!button) {
		return;
	}

	nodeService.setView(button.dataset.view);
	render({ nodes: nodeService.getNodes() });
};

const open = (event) => {
	if (event.target.closest('a, .dropdown')) {
		return;
	}

	const row = event.target.closest('.item');
	const nodeId = row?.dataset.nodeId;
	if (!nodeId) {
		return;
	}

	event.preventDefault();
	location.assign(`/nodes/${encodeURIComponent(nodeId)}`);
};

nodeService.subscribe([render]);
setInterval(() => render({ nodes: nodeService.getNodes() }), 60000);
module.addEventListener('input', search);
module.addEventListener('click', toggleFilter);
module.addEventListener('click', switchView);
module.addEventListener('click', open);
desktopQuery.addEventListener('change', () => render({ nodes: nodeService.getNodes() }));

import('fleet/sites/admin_add');
import('fleet/sites/admin_remove');
import('fleet/sites/node_remove');
import('fleet/sites/system_updates');
import('fleet/sites/app_updates');
