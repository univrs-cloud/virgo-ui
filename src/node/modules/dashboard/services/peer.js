import Job from 'stores/job';
import Host from 'stores/host';
import Docker from 'stores/docker';
import Share from 'stores/share';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';

const { subscribe } = createSubscription({
	stores: [
		{
			store: Job,
			propertyNames: ['jobs']
		},
		{
			store: Host,
			propertyNames: ['system', 'discovery', 'peers', 'externalPeers', 'replications']
		},
		{
			store: Docker,
			propertyNames: ['configured']
		},
		{
			store: Share,
			propertyNames: ['shares']
		}
	],
	filters: {
		jobs: isPeerJob
	},
	attachStore: storeAttach.beforeCallbacks,
	mapState: (properties) => {
		return {
			...properties,
			replicationProblems: composeReplicationProblems(properties?.replications, properties?.configured, properties?.shares)
		};
	}
});

function isPeerJob(job) {
	return _.includes(['host:peer:adopt', 'host:network:virtualIp:promote', 'host:network:virtualIp:handover'], job?.name);
}

function composeReplicationProblems(replications, configured, shares) {
	return _.flatMap(_.toPairs(replications), ([dataset, entries]) => {
		const app = _.find(configured, (entry) => { return entry.type === 'app' && _.toLower(entry.dataset) === _.toLower(dataset); });
		const share = _.find(shares, (entry) => { return _.toLower(entry.dataset) === _.toLower(dataset); });
		const item = (app ? { type: 'app', name: app.name, title: app.title } : (share ? { type: (share.isBackupDisk ? 'backupDisk' : 'folder'), name: share.name, title: share.comment } : { type: null, name: null, title: dataset }));
		return _.map(_.filter(entries, (entry) => { return entry.isEnabled && (entry.state === 'failed' || entry.isBehind); }), (entry) => {
			return { ...item, nodeId: entry.nodeId, isFailed: entry.state === 'failed' };
		});
	});
}

function findTemplate(templates, name) {
	const appName = _.toLower(name);
	return _.find(templates, (template) => {
		const templateName = _.toLower(template.name);
		return templateName === appName || (template.multiple === true && _.startsWith(appName, `${templateName}-`));
	});
}

const getNotReplicated = (nodeId) => {
	const datasets = _.map(_.keys(_.pickBy(Host.getReplications(), (entries) => { return _.some(entries, { nodeId, isEnabled: true }); })), _.toLower);
	const isReplicated = (location) => { return _.some(datasets, (dataset) => { return _.startsWith(`${_.toLower(location)}/`, `${dataset}/`); }); };
	const apps = _.filter(Docker.getConfigured(), (entry) => {
		return entry.type === 'app' && entry.hasDataset && _.toLower(findTemplate(Docker.getTemplates(), entry.name)?.scope) !== 'node' && !isReplicated(entry.dataset);
	});
	const shares = _.filter(Share.getShares(), (share) => { return share.isEnabled && !isReplicated(share.dataset || _.trimStart(share.path, '/')); });
	return _.sortBy([
		..._.map(apps, (app) => { return { type: 'app', title: app.title }; }),
		..._.map(shares, (share) => { return { type: (share.isBackupDisk ? 'backupDisk' : 'folder'), title: (share.comment || share.name) }; })
	], ['type', (item) => { return _.toLower(item.title); }]);
};

const getSystem = () => {
	return Host.getSystem();
};

const getDiscovered = () => {
	return (_.isArray(Host.getDiscovery()) ? Host.getDiscovery() : []);
};

const getPeers = () => {
	return Host.getPeers() || [];
};

const getExternalPeers = () => {
	return Host.getExternalPeers() || [];
};

const adoptPeer = (data) => {
	Host.adoptPeer(data);
};

const adoptExternalPeer = (data) => {
	Host.adoptExternalPeer(data);
};

const removePeer = (data) => {
	Host.removePeer(data);
};

const promoteVirtualIp = () => {
	Host.promoteVirtualIp();
};

const handoverVirtualIp = (data) => {
	Host.handoverVirtualIp(data);
};

export {
	subscribe,
	getSystem,
	getDiscovered,
	getPeers,
	getExternalPeers,
	getNotReplicated,
	adoptPeer,
	adoptExternalPeer,
	removePeer,
	promoteVirtualIp,
	handoverVirtualIp,
};
