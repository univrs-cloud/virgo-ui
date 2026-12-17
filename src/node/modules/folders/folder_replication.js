import * as folderService from 'node/modules/folders/services/folder';

const module = document.querySelector('#folders');

const toggleReplication = (event) => {
	if (!event.target.classList.contains('replication-switch')) {
		return;
	}

	event.detail.target.blur();
	event.target.dataset.pending = 'true';
	const data = {
		dataset: event.target.dataset.replicationDataset,
		nodeId: event.target.dataset.replicationNode,
		isEnabled: event.target.checked
	};
	folderService.toggleReplication(data);
};

module.addEventListener('switch-changed', toggleReplication);
