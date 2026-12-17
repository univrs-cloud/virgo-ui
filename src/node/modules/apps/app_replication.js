import * as appService from 'node/modules/apps/services/app';

const module = document.querySelector('#apps');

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
	appService.toggleReplication(data);
};

module.addEventListener('switch-changed', toggleReplication);
