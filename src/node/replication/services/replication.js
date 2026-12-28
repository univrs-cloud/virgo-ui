import Job from 'stores/job';
import Host from 'stores/host';

const isReplicationJob = (job) => {
	return _.includes(['host:replications:toggle', 'host:replications:retry', 'host:replications:delete'], job?.name);
};

const getReplicationJobs = () => {
	return _.filter(Job.getJobs() || [], isReplicationJob);
};

const getReplications = () => {
	return Host.getReplications();
};

const getReceivedReplications = () => {
	return Host.getReceivedReplications();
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

const toggleReplication = (data) => {
	Host.toggleReplication(data);
};

const retryReplication = (data) => {
	Host.retryReplication(data);
};

const deleteReplica = (data) => {
	Host.deleteReplica(data);
};

export {
	isReplicationJob,
	getReplicationJobs,
	getReplications,
	getReceivedReplications,
	getReplicationNodes,
	toggleReplication,
	retryReplication,
	deleteReplica
};
