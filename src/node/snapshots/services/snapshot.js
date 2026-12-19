import Host from 'stores/host';
import Indexer from 'stores/indexer';

const getRules = () => {
	return Host.getSnapshotRules();
};

const searchSnapshots = (query) => {
	return Indexer.search(query);
};

const browseSnapshot = (config) => {
	return Indexer.browse(config);
};

const browseSnapshotChanges = (config) => {
	return Indexer.browseChanges(config);
};

const getRestoreFolders = (path, dataset) => {
	return Indexer.getRestoreFolders(path, dataset);
};

const inspectRestore = (config) => {
	return Indexer.inspectRestore(config);
};

const restoreSnapshotFile = (config) => {
	return Indexer.restore(config);
};

const restoreSnapshotSelection = (config) => {
	return Indexer.restoreSelection(config);
};

export {
	getRules,
	searchSnapshots,
	browseSnapshot,
	browseSnapshotChanges,
	getRestoreFolders,
	inspectRestore,
	restoreSnapshotFile,
	restoreSnapshotSelection
};
