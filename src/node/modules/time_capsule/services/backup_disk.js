import Job from 'stores/job';
import Host from 'stores/host';
import Share from 'stores/share';
import User from 'stores/user';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';

const DEFAULT_NETWORK_INTERFACE_SPEED_BPS = 1_000_000_000;

const { subscribe } = createSubscription({
	stores: [
		{
			store: Job,
			propertyNames: ['jobs']
		},
		{
			store: Host,
			propertyNames: ['system', 'snapshots', 'snapshotRules', 'discovery', 'peers', 'externalPeers', 'replications']
		},
		{
			store: Share,
			propertyNames: ['shares', 'clients']
		},
		{
			store: User,
			propertyNames: ['users']
		}
	],
	filters: {
		jobs: isBackupDisksJob
	},
	attachStore: storeAttach.beforeCallbacks,
	mapState: (properties) => {
		const backupDisks = composeBackupDisks(properties?.shares, properties?.clients, properties?.snapshots);
		const networkInterface = _.find(properties?.system?.networkInterfaces, { default: true });
		return {
			backupDisks,
			networkInterface,
			jobs: properties?.jobs || [],
			isVirtualIpHolder: Boolean(properties?.system?.virtualIp?.holding)
		};
	}
});

function isBackupDisksJob(job) {
	return _.startsWith(job?.name, 'share');
}

function composeBackupDisks(shares, clients, snapshots) {
	const backupDisks = filterBackupDisks(shares);
	if (_.isNull(backupDisks)) {
		return null;
	}

	return _.map(backupDisks, (backupDisk) => {
		const backupDiskClients = getBackupDiskClients(backupDisk, clients);
		return {
			...backupDisk,
			clients: backupDiskClients,
			snapshots: _.filter(_.values(snapshots), (snapshot) => { return Boolean(backupDisk.snapshotPolicy) && _.toLower(snapshot.dataset) === _.toLower(backupDisk.dataset); }),
			network: { rx: _.sumBy(backupDiskClients, 'rx'), tx: _.sumBy(backupDiskClients, 'tx') }
		};
	});
}

function getBackupDiskClients(backupDisk, clients) {
	const name = _.toLower(backupDisk.name);
	const sessions = _.map((_.isArray(clients) ? clients : []), (session) => {
		return { ...session, shares: _.uniq(_.map(session.shares, _.toLower)) };
	});
	return _.sortBy(_.map(_.groupBy(_.filter(sessions, (session) => { return _.includes(session.shares, name); }), 'address'), (group, address) => {
		return {
			address,
			usernames: _.sortBy(_.uniq(_.map(group, 'username')), _.toLower),
			rx: _.sumBy(group, (session) => { return (session.rx || 0) / _.size(session.shares); }),
			tx: _.sumBy(group, (session) => { return (session.tx || 0) / _.size(session.shares); })
		};
	}), 'address');
}

function filterBackupDisks(shares) {
	if (_.isNull(shares)) {
		return null;
	}

	return _.orderBy(
		_.filter(shares, { isBackupDisk: true }),
		[(entity) => { return entity.name.toLowerCase(); }],
		['asc']
	);
}

const getJobs = () => {
	return _.filter(Job.getJobs() || [], isBackupDisksJob);
};

const getSystem = () => {
	return Host.getSystem();
};

const getBackupDisks = () => {
	return composeBackupDisks(Share.getShares(), Share.getClients(), Host.getSnapshots());
};

const getSnapshotRules = () => {
	return Host.getSnapshotRules();
};

const getReplications = () => {
	return Host.getReplications();
};

const toggleReplication = (data) => {
	return Host.toggleReplication(data);
};

const getReplicationNodes = () => {
	return [
		..._.map(Host.getPeers(), (peer) => {
			return { id: peer.id, name: (peer.name || peer.address), isExternal: false, isOnline: _.some(Host.getDiscovery(), { id: peer.id }) };
		}),
		..._.map(_.filter(Host.getExternalPeers(), { role: 'recipient' }), (peer) => {
			return { id: peer.id, name: (peer.name || peer.address), isExternal: true, isOnline: null };
		})
	];
};

const getDefaultNetworkInterface = () => {
	return _.find(Host.getSystem()?.networkInterfaces, { default: true });
};

const getDefaultNetworkInterfaceSpeed = () => {
	return ((getDefaultNetworkInterface()?.speed || (DEFAULT_NETWORK_INTERFACE_SPEED_BPS / 1_000_000)) * 1_000_000 / 8);
};

const createBackupDisk = (data) => {
	data.type = 'backupDisk';
	Share.createShare(data);
};

const updateBackupDisk = (data) => {
	data.type = 'backupDisk';
	Share.updateShare(data);
};

const toggleBackupDisk = (data) => {
	data.type = 'backupDisk';
	Share.toggleShare(data);
};

const deleteBackupDisk = (data) => {
	data.type = 'backupDisk';
	Share.deleteShare(data);
};

const updateBackupDiskSnapshots = (data) => {
	data.type = 'backupDisk';
	Share.updateSnapshots(data);
};

const rollbackBackupDisk = (data) => {
	data.type = 'backupDisk';
	Share.rollback(data);
};

export {
	subscribe,
	getJobs,
	getSystem,
	getBackupDisks,
	getSnapshotRules,
	getReplicationNodes,
	getReplications,
	toggleReplication,
	getDefaultNetworkInterface,
	getDefaultNetworkInterfaceSpeed,
	createBackupDisk,
	updateBackupDisk,
	toggleBackupDisk,
	deleteBackupDisk,
	updateBackupDiskSnapshots,
	rollbackBackupDisk
};
