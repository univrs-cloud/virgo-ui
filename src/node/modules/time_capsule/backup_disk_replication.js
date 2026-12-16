import * as backupDiskService from 'node/modules/time_capsule/services/backup_disk';

const module = document.querySelector('#time-capsule');

const toggleReplication = async (event) => {
	if (!event.target.classList.contains('replication-switch')) {
		return;
	}

	event.detail.target.blur();
	const data = {
		dataset: event.target.dataset.replicationDataset,
		nodeId: event.target.dataset.replicationNode,
		isEnabled: event.target.checked
	};
	try {
		const result = await backupDiskService.toggleReplication(data);
		if (result?.status !== 'succeeded') {
			event.target.checked = !data.isEnabled;
			notifier.add({ title: result?.message || 'Could not change replication.', type: 'error', duration: 0 });
		}
	} catch (error) {
		event.target.checked = !data.isEnabled;
		notifier.add({ title: 'Could not change replication.', type: 'error', duration: 0 });
	}
};

module.addEventListener('switch-changed', toggleReplication);
