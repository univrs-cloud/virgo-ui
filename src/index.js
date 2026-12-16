import 'assets/scss/index.scss';
import 'libs/lodash';
import 'libs/bootstrap';
import 'libs/primary_menu';
import 'libs/color_mode';
import 'libs/dialog';
import 'libs/table_scrollbar';
import 'libs/attention_sounds';
import 'libs/components';
import * as runtimeService from 'libs/services/runtime';
import { forNode, isAvailable } from 'libs/webrtc_transport';

try {
	let encodedAccount = _.find(_.map(location.hostname.toLowerCase().split('.'), (label) => {
		return document.cookie.match('(^|;)\\s*account_' + label + '\\s*=\\s*([^;]+)')?.pop();
	}));
	let decodedAccountJson = atob(encodedAccount);
	window.account = JSON.parse(decodedAccountJson);
} catch (error) {
	window.account = {};
}
window.isAuthenticated = !_.isEmpty(account);
window.isAdmin = isAuthenticated && _.includes(account.groups, 'admins');
window.runtimeRole = null;
let wasStarting = false;

const viewedNodeId = new URL(document.baseURI).pathname.match(/^\/nodes\/([^/]+)\//)?.[1] ?? null;
const onNodeView = Boolean(viewedNodeId);
if (onNodeView && isAuthenticated && isAvailable()) {
	forNode(viewedNodeId).catch((error) => {});
}

const render = async (state) => {
	if (_.isNull(state.setupCompleted) || state.update === -1) {
		return;
	}
	
	unsubscribe?.();
	unsubscribe = null;

	if (state.setupCompleted === false) {
		try {
			await import('setup/main');
			await import('setup/navigation');
		} catch (error) {
			alert(`Error during application initialization<br><br>${error}`, );
			console.error('Error during application initialization:', error);
		}
	} else if (location.pathname === '/login') {
		if (isAuthenticated) {
			location.replace('/');
			return;
		}

		await import('node/login');
	} else if (isAdmin && !_.isNull(state.update)) {
		const updateView = await import('node/update');
		updateView.enter({ startRouter: true });
		await import('node/power');
		await import('node/favicon');
	} else if (state.update?.state === 'running') {
		await import('node/maintenance');
		await import('node/favicon');
	} else {
		try {
			await Promise.all([
				import('node/jobs'),
				import('node/connection'),
				import('node/header'),
				import('node/main'),
				import('node/power'),
				import('node/reboot_required'),
				import('node/peer_requests'),
				import('node/session'),
				import('node/favicon'),
				...(isAdmin ? [import('node/terminal')] : [import('node/maintenance')])
			]);
			const { modulesLoaded } = await import('node/modules');
			await modulesLoaded;
			await import('node/navigation');
		} catch (error) {
			alert(`Error during application initialization<br><br>${error}`, );
			console.error('Error during application initialization:', error);
		}
	}
};

const runtime = async (state) => {
	if (state.starting) {
		wasStarting = true;
		await import('node/starting');
		return;
	}

	if (_.isNull(state.role)) {
		return;
	}

	if (wasStarting) {
		location.reload();
		return;
	}

	runtimeRole = state.role;
	unsubscribe?.();
	unsubscribe = null;

	if (runtimeRole === 'fleet') {
		// Push notifications are a fleet-only concern: register the service worker (and silently
		// re-subscribe an already-opted-in install) here so the node role never installs a worker.
		if (isAuthenticated) {
			import('fleet/services/push').then((pushService) => { pushService.init(); }).catch((error) => {});
		}
		if (onNodeView) {
			try {
				const assetBridge = await import('libs/node_asset_bridge');
				assetBridge.start(viewedNodeId);
				await assetBridge.prepareTransport(viewedNodeId);
			} catch (error) {
				console.error('Error preparing the node asset transport:', error);
			}
		}
		if (!onNodeView) {
			// Every fleet screen (auth, MFA, app) is page-routed; the router's guards redirect based
			// on isAuthenticated + account.mfa and lazily build the app shell for satisfied routes.
			try {
				await import('fleet/navigation');
			} catch (error) {
				alert(`Error during application initialization<br><br>${error}`, );
				console.error('Error during application initialization:', error);
			}
			return;
		}
	}

	const bootstrapService = await import('libs/services/bootstrap');
	unsubscribe = bootstrapService.subscribe([render]);
};

let unsubscribe = runtimeService.subscribe([runtime]);
