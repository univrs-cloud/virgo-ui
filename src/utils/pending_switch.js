const findSwitchJob = (jobs, element) => {
	if (element.classList.contains('replication-switch')) {
		return _.find(jobs, { name: 'host:replications:toggle', data: { config: { dataset: element.dataset.replicationDataset, nodeId: element.dataset.replicationNode } } });
	}

	return _.find(jobs, { name: 'share:toggle', data: { config: { name: element.closest('.item').dataset.id } } });
};

const holdPendingSwitch = (jobs) => {
	return (fromEl, toEl) => {
		if (fromEl.matches('.replication-retry') && fromEl.dataset.pending && toEl.dataset.replicationDataset === fromEl.dataset.replicationDataset && toEl.dataset.replicationNode === fromEl.dataset.replicationNode) {
			if (!toEl.hasAttribute('disabled')) {
				return false;
			}

			delete fromEl.dataset.pending;
			return;
		}

		if (!fromEl.matches('.share-switch, .replication-switch') || !fromEl.dataset.pending) {
			return;
		}

		if (toEl.dataset.replicationDataset !== fromEl.dataset.replicationDataset || toEl.dataset.replicationNode !== fromEl.dataset.replicationNode) {
			return;
		}

		const job = findSwitchJob(jobs, fromEl);
		if (job?.progress?.state === 'failed') {
			delete fromEl.dataset.pending;
			fromEl.checked = !fromEl.checked;
			fromEl.disabled = false;
			return false;
		}

		if (!job && toEl.hasAttribute('checked') === fromEl.checked) {
			delete fromEl.dataset.pending;
			return;
		}

		fromEl.disabled = toEl.hasAttribute('disabled');
		return false;
	};
};

export {
	holdPendingSwitch
};
