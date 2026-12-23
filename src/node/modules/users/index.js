import page from 'page';
import modulePartial from 'node/modules/users/partials/index.html';
import userPartial from 'node/modules/users/partials/user.html';
import userActionsPartial from 'node/modules/users/partials/user_actions.html';
import userDetailsPartial from 'node/modules/users/partials/user_details.html';
import sessionsPartial from 'node/modules/users/partials/sessions.html';
import filtersPartial from 'node/modules/users/partials/filters.html';
import noResultsImage from 'assets/img/illustrations/no-results.svg';
import * as userService from 'node/modules/users/services/user';
import { filterListByQuery } from 'utils/list_search';

const moduleTemplate = _.template(modulePartial);
const userTemplate = _.template(userPartial);
const userActionsTemplate = _.template(userActionsPartial);
const userDetailsTemplate = _.template(userDetailsPartial);
const sessionsTemplate = _.template(sessionsPartial);
const filtersTemplate = _.template(filtersPartial);
document.querySelector('main .modules').insertAdjacentHTML('beforeend', moduleTemplate({ noResultsImage }));
const module = document.querySelector('#users');
const loading = module.querySelector('.loading');
const createButton = module.querySelector('[data-bs-target="#user-create"]');
const container = module.querySelector('.container-fluid');
const searchInput = module.querySelector('.search');
const listCount = module.querySelector('.list-count');
const filterMenu = module.querySelector('.filter-menu');
const filterCount = module.querySelector('.filter-count');
const table = container.querySelector('.table');
const tableScroll = container.querySelector('.table-scroll');
const noResults = container.querySelector('.no-results');
const details = container.querySelector('.details');
let routeUid = null;
let searchTimer;
let searchValue = '';
const filterGroups = [
	{ key: 'state', order: ['unlocked', 'locked', 'replicated'], defaults: ['unlocked', 'locked'] },
	{ key: 'twoFactor', order: ['on', 'off'], defaults: ['on', 'off'] },
	{ key: 'shell', order: ['yes', 'no'], defaults: ['yes', 'no'] },
	{ key: 'sessions', order: ['active', 'inactive', 'none'], defaults: ['active', 'none'] }
];
let filters = userService.getFilters();
let tableOrder = {
	field: 'username',
	direction: 'asc'
};
const userTabs = {};

const openProfile = async (event) => {
	const link = event.target.closest('a[href="/users/profile"]');
	if (!link) {
		return;
	}

	event.preventDefault();
	await bootstrap.Tooltip.getInstance(link)?.hide();
	page(link.getAttribute('href'));
};

const expand = (event) => {
	if (event.target.closest('a, .dropdown')) {
		return;
	}

	const row = event.target.closest('.item');
	if (_.isNull(row) || row.dataset.isReplicated === 'true') {
		return;
	}

	event.preventDefault();
	page(`/users/${row.dataset.uid}`);
};

const compress = (event) => {
	if (!event.target.closest('button')?.classList.contains('compress')) {
		return;
	}

	event.preventDefault();
	page('/users');
};

const selectTab = (event) => {
	const button = event.target.closest('[data-user-tab]');
	const uid = button?.closest('.item')?.dataset?.uid;
	if (!uid) {
		return;
	}

	userTabs[uid] = button.dataset.userTab;
	renderUserDetails(uid);
};

const renderUserDetails = (uid) => {
	if (!uid) {
		return;
	}

	const user = _.find(userService.getUsers(), { uid: Number(uid) });
	if (!user) {
		return;
	}

	if (user.isReplicated) {
		page('/users');
		return;
	}

	const jobs = _.filter(userService.getJobs(), (job) => { return job.data?.config?.username === user.username; });
	const sessions = _.filter(userService.getSessions(), (session) => { return _.toLower(session.username) === _.toLower(user.username); });
	const isSameAsLoggedIn = (user.username === account?.user);
	const isVirtualIpHolder = Boolean(userService.getSystem()?.virtualIp?.holding);
	const sessionsList = sessionsTemplate({ sessions, moment });
	morphdom(
		details,
		`<div>${userDetailsTemplate({ user, jobs, sessions, isSameAsLoggedIn, isVirtualIpHolder, sessionsList, userActionsTemplate, activeTab: userTabs[uid] || 'overview' })}</div>`,
		{ childrenOnly: true }
	);
};

const hideUserDetails = () => {
	details.classList.remove('d-block');
	details.innerHTML = '';
};

const handleRoute = (ctx) => {
	userService.listSessions().catch(() => {});
	const uid = ctx?.params?.uid;
	routeUid = (_.isEmpty(uid) ? null : uid);
	_.each(_.keys(userTabs), (key) => {
		if (key !== routeUid) {
			delete userTabs[key];
		}
	});
	if (_.isNull(routeUid)) {
		hideUserDetails();
		return;
	}

	renderUserDetails(routeUid);
	details.classList.add('d-block');
};

const search = (event) => {
	clearTimeout(searchTimer);
	searchTimer = setTimeout(() => {
		searchValue = event.target.value;
		const users = userService.getUsers();
		const sessions = userService.getSessions();
		const jobs = userService.getJobs();
		render({ users, sessions, jobs });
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
	userService.setFilters(filters);
	const users = userService.getUsers();
	const sessions = userService.getSessions();
	const jobs = userService.getJobs();
	render({ users, sessions, jobs });
};

const filterValue = (user, key) => {
	if (key === 'state') {
		if (user.isReplicated) {
			return 'replicated';
		}

		return (user.isDisabled ? 'locked' : 'unlocked');
	}

	if (key === 'twoFactor') {
		return (_.includes(user.groups, 'two-factor') ? 'on' : 'off');
	}

	if (user.isReplicated) {
		return '';
	}

	if (key === 'shell') {
		return (_.includes(user.shell, 'nologin') ? 'no' : 'yes');
	}

	const sessions = _.filter(userService.getSessions(), (session) => { return _.toLower(session.username) === _.toLower(user.username); });
	if (_.isEmpty(sessions)) {
		return 'none';
	}

	return (_.some(sessions, 'isConnected') ? 'active' : 'inactive');
};

const matchesFilters = (user, exceptKey) => {
	return _.every(filters, (values, key) => {
		return key === exceptKey || _.isEmpty(values) || values.includes(filterValue(user, key));
	});
};

const renderFilters = (allUsers, searchedUsers) => {
	const groups = _.map(filterGroups, ({ key, order, defaults }) => {
		const present = _.union(defaults, _.map(allUsers, (user) => { return filterValue(user, key); }), filters[key]);
		const values = _.intersection(order, present);
		const counts = _.countBy(_.filter(searchedUsers, (user) => { return matchesFilters(user, key); }), (user) => { return filterValue(user, key); });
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
	tableOrder.field = cell.dataset.field;
	tableOrder.direction = (cell.classList.contains('asc') ? 'desc' : 'asc');
	_.each(table.querySelectorAll('thead th'), (cell) => { cell.classList.remove('asc', 'desc'); });
	cell.classList.add(tableOrder.direction);
	const users = userService.getUsers();
	const sessions = userService.getSessions();
	const jobs = userService.getJobs();
	render({ users, sessions, jobs });
};

const renderCreateButton = (state) => {
	createButton.classList.toggle('d-none', !state.isVirtualIpHolder);
};

const render = (state) => {
	if (_.isNull(state.users)) {
		return;
	}
	
	let users = state.users;
	users = filterListByQuery(users, searchValue, ['username', 'email', 'fullname', 'groups', 'shell', 'uid']);
	renderFilters(state.users, users);
	users = _.filter(users, (user) => { return matchesFilters(user); });
	const total = _.size(state.users);
	const noun = (total === 1 ? 'user' : 'users');
	listCount.textContent = (_.trim(searchValue) || _.some(filters, _.size) ? `${_.size(users)} of ${total} ${noun}` : `${total} ${noun}`);
	users = _.orderBy(users,
		[
			(user) => {
				const value = _.get(user, tableOrder.field);
				return typeof value === 'number' ? value : String(value ?? '').toLowerCase();
			}
		],
		[tableOrder.direction]
	);
	const isVirtualIpHolder = Boolean(userService.getSystem()?.virtualIp?.holding);
	const rows = _.join(_.map(users, (user) => {
		const jobs = _.filter(state.jobs, (job) => { return job.data?.config?.username === user.username; });
		const sessions = _.filter(state.sessions, (session) => { return _.toLower(session.username) === _.toLower(user.username); });
		const isSameAsLoggedIn = (user.username === account?.user);
		return userTemplate({ user, sessions, jobs, isSameAsLoggedIn, isVirtualIpHolder, userActionsTemplate });
	}), '');
	
	morphdom(
		table.querySelector('tbody'),
		`<tbody>${rows}</tbody>`,
		{ childrenOnly: true }
	);

	if (routeUid && !_.some(state.users, { uid: Number(routeUid) })) {
		page('/users');
	}

	const detailsUid = routeUid || container.querySelector('.details .item')?.dataset.uid;
	if (detailsUid) {
		renderUserDetails(detailsUid);
	}

	const hasNoMatch = (!_.isEmpty(state.users) && _.isEmpty(users));
	tableScroll.classList.toggle('d-none', hasNoMatch);
	noResults.classList.toggle('d-none', !hasNoMatch);
	loading.classList.add('d-none');
	container.classList.remove('d-none');
};

searchInput.addEventListener('input', search);
filterMenu.addEventListener('click', toggleFilter);
table.querySelector('thead').addEventListener('click', order);
table.querySelector('tbody').addEventListener('click', openProfile);
table.querySelector('tbody').addEventListener('click', expand);
module.addEventListener('click', compress);
module.addEventListener('click', selectTab);
module.onRoute = handleRoute;

userService.subscribe([render, renderCreateButton]);

import('node/modules/users/user_create');
import('node/modules/users/user_update');
import('node/modules/users/user_password');
import('node/modules/users/user_delete');
import('node/modules/users/user_access_control');
import('node/modules/users/user_sessions');
