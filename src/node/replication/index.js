import * as replicationService from 'node/replication/services/replication';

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
	replicationService.toggleReplication(data);
};

const retryReplication = (event) => {
	const button = event.target.closest('.replication-retry');
	if (!button) {
		return;
	}

	button.dataset.pending = 'true';
	button.setAttribute('disabled', '');
	const data = {
		dataset: button.dataset.replicationDataset,
		nodeId: button.dataset.replicationNode
	};
	replicationService.retryReplication(data);
};

document.addEventListener('switch-changed', toggleReplication);
document.addEventListener('click', retryReplication);
