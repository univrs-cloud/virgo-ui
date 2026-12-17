import Job from 'stores/job';
import Host from 'stores/host';
import Share from 'stores/share';
import User from 'stores/user';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';
import { composeReplicationNodes } from 'utils/replication_nodes';

const DEFAULT_NETWORK_INTERFACE_SPEED_BPS = 1_000_000_000;

const { subscribe } = createSubscription({
	stores: [
		{
			store: Job,
			propertyNames: ['jobs']
		},
		{
			store: Host,
			propertyNames: ['system', 'snapshots', 'snapshotRules', 'discovery', 'peers', 'externalPeers', 'replications', 'receivedReplications']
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
		jobs: (job) => { return isBackupDisksJob(job) || isReplicationJob(job); }
	},
	attachStore: storeAttach.beforeCallbacks,
	mapState: (properties) => {
		const backupDisks = composeBackupDisks(properties?.shares, properties?.clients, properties?.snapshots, Boolean(properties?.system?.virtualIp?.holding));
		const networkInterface = _.find(properties?.system?.networkInterfaces, { default: true });
		return {
			backupDisks,
			networkInterface,
			jobs: _.filter(properties?.jobs, isBackupDisksJob),
			isVirtualIpHolder: Boolean(properties?.system?.virtualIp?.holding)
		};
	}
});

function isBackupDisksJob(job) {
	return _.startsWith(job?.name, 'share');
}

function isReplicationJob(job) {
	return job?.name === 'host:replications:toggle';
}

function composeBackupDisks(shares, clients, snapshots, isVirtualIpHolder) {
	const backupDisks = filterBackupDisks(shares);
	if (_.isNull(backupDisks)) {
		return null;
	}

	return _.map(backupDisks, (backupDisk) => {
		const backupDiskClients = getBackupDiskClients(backupDisk, clients);
		return {
			...backupDisk,
			isReplicated: (!isVirtualIpHolder && Boolean(backupDisk.replicaOf)),
			isNotReplicated: (backupDisk.hasDataset === false || (!isVirtualIpHolder && backupDisk.replicaOf === null)),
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

const getReplicationJobs = () => {
	return _.filter(Job.getJobs() || [], isReplicationJob);
};

const getSystem = () => {
	return Host.getSystem();
};

const getBackupDisks = () => {
	return composeBackupDisks(Share.getShares(), Share.getClients(), Host.getSnapshots(), Boolean(Host.getSystem()?.virtualIp?.holding));
};

const getSnapshotRules = () => {
	return Host.getSnapshotRules();
};

const getReplications = () => {
	return Host.getReplications();
};

const getReceivedReplications = () => {
	return Host.getReceivedReplications();
};

const toggleReplication = (data) => {
	Host.toggleReplication(data);
};

const getReplicationNodes = () => {
	return composeReplicationNodes(Host.getPeers(), Host.getExternalPeers(), Host.getDiscovery());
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
	getReplicationJobs,
	getSystem,
	getBackupDisks,
	getSnapshotRules,
	getReplicationNodes,
	getReplications,
	getReceivedReplications,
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
