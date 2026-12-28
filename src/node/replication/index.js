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

const deleteReplica = async (event) => {
	const button = event.target.closest('.replica-delete');
	if (!button) {
		return;
	}

	const { replicationDataset: dataset, title } = button.dataset;
	if (!await confirm(`Are you sure you want to delete the ${_.escape(title)} data on this node?<br><br>The ${_.escape(title)} data on this node and all its snapshots will be <strong>permanently deleted</strong>. ${_.escape(title)} then replicates here again from the start.`, { buttons: [{ text: 'Delete data', class: 'btn-solid theme-danger' }], acknowledge: 'I understand this permanently erases data and this cannot be undone' })) {
		return;
	}

	replicationService.deleteReplica({ dataset });
};

document.addEventListener('switch-changed', toggleReplication);
document.addEventListener('click', retryReplication);
document.addEventListener('click', deleteReplica);
