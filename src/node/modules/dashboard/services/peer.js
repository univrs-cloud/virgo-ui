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
	return job?.name === 'host:peer:adopt';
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
	adoptPeer,
	adoptExternalPeer,
	removePeer,
	promoteVirtualIp,
	handoverVirtualIp,
};
