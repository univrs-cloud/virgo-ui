import * as backupDiskService from 'node/modules/time_capsule/services/backup_disk';

const module = document.querySelector('#time-capsule');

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
	backupDiskService.toggleReplication(data);
};

module.addEventListener('switch-changed', toggleReplication);
