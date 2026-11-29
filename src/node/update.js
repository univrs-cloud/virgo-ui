import page from 'page';
import headerPartial from 'node/partials/header.html';
import navigationPartial from 'node/partials/navigation_update.html';
import nodePickerPartial from 'fleet/partials/node_picker.html';
import updatePartial from 'node/partials/update.html';
import updateProgressPartial from 'node/partials/update_progress.html';
import * as account from 'node/account';
import * as softwareService from 'node/services/software';
import * as nodeService from 'node/services/node';
import * as powerService from 'node/services/power';
import * as updateMode from 'libs/update_mode';
import { getNodeViewId, getNodeViewBase, initNodeView } from 'node/view';

const UPDATE_PATH = '/system-update';

let isScrollEventAttached = false;
let shouldScroll = true;
let isEntered = false;
let header = null;
let main = null;
let container = null;
let row = null;
const headerTemplate = _.template(headerPartial);
const navigationTemplate = _.template(navigationPartial);
const nodePickerTemplate = _.template(nodePickerPartial);
const updateTemplate = _.template(updatePartial);
const updateProgressTemplate = _.template(updateProgressPartial);

const complete = (event) => {
	if (event.target.dataset.action !== 'complete') {
		return;
	}

	event.preventDefault();
	event.target.disabled = true;
	softwareService.completeUpdate();
};

const reboot = (event) => {
	if (event.target.dataset.action !== 'reboot') {
		return;
	}

	if (event.target.disabled) {
		return;
	}

	event.preventDefault();
	event.target.disabled = true;
	powerService.reboot();
};

const renderNavigation = async () => {
	_.each(header.querySelectorAll('.navbar .nav, .menu-drawer .navbar-nav'), (nav) => {
		morphdom(
			nav,
			`<div>${navigationTemplate()}</div>`,
			{ childrenOnly: true }
		);
	});
};

const renderNodePicker = (state) => {
	if (_.isNull(state.nodes)) {
		return;
	}

	const nodeId = getNodeViewId();
	const currentNode = nodeId ? _.find(state.nodes, { nodeId }) : state.nodes[0];
	const currentNodeLabel = currentNode?.name || currentNode?.nodeId || '';
	const currentNodeTitle = _.join(_.compact([currentNodeLabel, _.toLower(currentNode?.domainName)]), ' · ');
	_.each(document.querySelectorAll('header .navbar > .nodes, .menu-drawer .drawer-title'), (container) => {
		const isDrawer = !_.isNull(container.closest('.menu-drawer'));
		morphdom(container, `<div>${nodePickerTemplate({ nodes: state.nodes, currentNodeLabel, currentNodeTitle, currentNodeId: nodeId, isDrawer })}</div>`, { childrenOnly: true });
	});
};

const render = (state) => {
	let update = state.update;
	if (_.isNull(update)) {
		location.replace(runtimeRole === 'node' ? '/' : (getNodeViewBase() || '/'));
		return;
	}

	if (update === -1) {
		return;
	}

	main.classList.add('d-none');
	if (!_.isUndefined(update.state) || !_.isEmpty(update.state)) {
		morphdom(
			row,
			`<div>${updateProgressTemplate({ update })}</div>`,
			{ childrenOnly: true }
		);
		const stepsList = container.querySelector('.steps ul');
		if (!isScrollEventAttached) {
			stepsList.addEventListener('scroll', (event) => {
				shouldScroll = (Math.abs(stepsList.scrollHeight - stepsList.scrollTop - stepsList.clientHeight) < 1);
			});
			isScrollEventAttached = true;
		}
		if (!_.isNull(stepsList) && shouldScroll) {
			stepsList.scrollTop = stepsList.scrollHeight;
		}
		container.classList.remove('d-none');
	}
};

const mount = () => {
	header = document.querySelector('header');
	main = document.querySelector('main');
	if (_.isNull(document.querySelector('#update'))) {
		main.insertAdjacentHTML('afterend', updateTemplate());
	}
	container = document.querySelector('#update');
	row = container.querySelector('.row');

	main.classList.add('d-none');
	morphdom(
		header,
		headerTemplate({ isUpdating: true })
	);
	renderNavigation();

	account.init();

	container.addEventListener('click', complete);
	container.addEventListener('click', reboot);
};

const enter = ({ startRouter = false } = {}) => {
	if (isEntered) {
		return;
	}

	isEntered = true;
	updateMode.enter();
	initNodeView();
	mount();

	if (startRouter) {
		page('*', (ctx) => {
			if (ctx.path.split('?')[0].split('#')[0] !== UPDATE_PATH) {
				page.redirect(UPDATE_PATH);
			}
		});
		page.start();
	}

	softwareService.subscribeToUpdate([render]);

	if (runtimeRole === 'fleet') {
		nodeService.subscribe([renderNodePicker]);
	}
};

export {
	enter
};
