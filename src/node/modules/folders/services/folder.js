import Job from 'stores/job';
import Docker from 'stores/docker';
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
			store: Docker,
			propertyNames: ['configured']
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
		jobs: (job) => { return isFoldersJob(job) || isReplicationJob(job); }
	},
	attachStore: storeAttach.beforeCallbacks,
	mapState: (properties) => {
		const folders = composeFolders(properties?.shares, properties?.clients, properties?.snapshots, properties?.configured, Boolean(properties?.system?.virtualIp?.holding));
		const networkInterface = _.find(properties?.system?.networkInterfaces, { default: true });
		return {
			folders,
			networkInterface,
			jobs: _.filter(properties?.jobs, isFoldersJob),
			isVirtualIpHolder: Boolean(properties?.system?.virtualIp?.holding)
		};
	}
});

function isFoldersJob(job) {
	return _.startsWith(job?.name, 'share');
}

function isReplicationJob(job) {
	return job?.name === 'host:replications:toggle';
}

function composeFolders(shares, clients, snapshots, configured, isVirtualIpHolder) {
	const folders = filterFolders(shares);
	if (_.isNull(folders)) {
		return null;
	}

	return _.map(folders, (folder) => {
		const folderClients = getFolderClients(folder, clients);
		const snapshotSource = getSnapshotSource(folder, configured);
		return {
			...folder,
			...snapshotSource,
			isCustom: !folder.path?.startsWith('/messier/folders/'),
			isReplicated: (!isVirtualIpHolder && Boolean(folder.replicaOf)),
			isNotReplicated: (folder.hasDataset === false || (!isVirtualIpHolder && folder.replicaOf === null)),
			clients: folderClients,
			snapshots: _.filter(_.values(snapshots), (snapshot) => { return Boolean(snapshotSource.snapshotDataset) && _.toLower(snapshot.dataset) === _.toLower(snapshotSource.snapshotDataset); }),
			network: { rx: _.sumBy(folderClients, 'rx'), tx: _.sumBy(folderClients, 'tx') }
		};
	});
}

function getSnapshotSource(folder, configured) {
	if (folder.snapshotPolicy) {
		return { snapshotDataset: folder.dataset, snapshotSource: null, snapshotBrowse: { dataset: folder.dataset, root: '' }, canChangeSnapshots: true };
	}

	const folderPath = `${_.toLower(folder.path)}/`;
	const app = _.find(configured, (entry) => { return entry.type === 'app' && Boolean(entry.dataset) && _.startsWith(folderPath, `/${_.toLower(entry.dataset)}/`); });
	if (!app) {
		return { snapshotDataset: null, snapshotSource: null, snapshotBrowse: null, canChangeSnapshots: false };
	}

	const relativePath = folder.path.slice(app.dataset.length + 1);
	const snapshotBrowse = (_.toLower(app.name) === 'nextcloud' && /^\/data\/[^/]+\/files$/.test(relativePath) ? { dataset: '', root: relativePath } : null);
	return { snapshotPolicy: app.snapshotPolicy || null, snapshotDataset: app.dataset, snapshotSource: app.title, snapshotBrowse, canChangeSnapshots: false };
}

function getFolderClients(folder, clients) {
	const name = _.toLower(folder.name);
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

function filterFolders(shares) {
	if (_.isNull(shares)) {
		return null;
	}

	return _.orderBy(
		_.filter(shares, { isBackupDisk: false }),
		[(entity) => { return entity.name.toLowerCase(); }],
		['asc']
	);
}

const getJobs = () => {
	return _.filter(Job.getJobs() || [], isFoldersJob);
};

const getReplicationJobs = () => {
	return _.filter(Job.getJobs() || [], isReplicationJob);
};

const getSystem = () => {
	return Host.getSystem();
};

const getFolders = () => {
	return composeFolders(Share.getShares(), Share.getClients(), Host.getSnapshots(), Docker.getConfigured(), Boolean(Host.getSystem()?.virtualIp?.holding));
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

const getCustomPaths = () => {
	return new Promise((resolve) => {
		Share.socket.once('share:paths:custom', resolve);
		Share.socket.emit('share:paths:custom');
	});
};

const createFolder = (data) => {
	data.type = 'folder';
	Share.createShare(data);
};

const updateFolder = (data) => {
	data.type = 'folder';
	Share.updateShare(data);
};

const toggleFolder = (data) => {
	data.type = 'folder';
	Share.toggleShare(data);
};

const deleteFolder = (data) => {
	data.type = 'folder';
	Share.deleteShare(data);
};

const updateFolderSnapshots = (data) => {
	data.type = 'folder';
	Share.updateSnapshots(data);
};

const rollbackFolder = (data) => {
	data.type = 'folder';
	Share.rollback(data);
};

export {
	subscribe,
	getJobs,
	getReplicationJobs,
	getSystem,
	getFolders,
	getSnapshotRules,
	getReplicationNodes,
	getReplications,
	getReceivedReplications,
	toggleReplication,
	getDefaultNetworkInterface,
	getDefaultNetworkInterfaceSpeed,
	getCustomPaths,
	createFolder,
	updateFolder,
	toggleFolder,
	deleteFolder,
	updateFolderSnapshots,
	rollbackFolder
};
