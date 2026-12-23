import Job from 'stores/job';
import Host from 'stores/host';
import Share from 'stores/share';
import User from 'stores/user';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';
import * as replicationService from 'node/replication/services/replication';

const FILTERS_KEY = 'time-capsule:filters';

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
		jobs: (job) => { return isBackupDisksJob(job) || replicationService.isReplicationJob(job); }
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

const getBackupDisks = () => {
	return composeBackupDisks(Share.getShares(), Share.getClients(), Host.getSnapshots(), Boolean(Host.getSystem()?.virtualIp?.holding));
};

const getFilters = () => {
	let stored = null;
	try {
		stored = JSON.parse(localStorage.getItem(FILTERS_KEY));
	} catch (error) {
		stored = null;
	}
	return {
		state: (_.isArray(stored?.state) ? stored.state : []),
		clients: (_.isArray(stored?.clients) ? stored.clients : []),
		snapshots: (_.isArray(stored?.snapshots) ? stored.snapshots : []),
		replication: (_.isArray(stored?.replication) ? stored.replication : [])
	};
};

const setFilters = (filters) => {
	try {
		localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
	} catch (error) {
		return;
	}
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
	getBackupDisks,
	getFilters,
	setFilters,
	createBackupDisk,
	updateBackupDisk,
	toggleBackupDisk,
	deleteBackupDisk,
	updateBackupDiskSnapshots,
	rollbackBackupDisk
};
