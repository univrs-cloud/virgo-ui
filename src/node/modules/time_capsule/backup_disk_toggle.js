import * as backupDiskService from 'node/modules/time_capsule/services/backup_disk';

const module = document.querySelector('#time-capsule');

const toggleBackupDisk = (event) => {
	if (!event.target.classList.contains('share-switch')) {
		return;
	}

	event.detail.target.blur();
	event.target.dataset.pending = 'true';
	const backupDisk = _.find(backupDiskService.getBackupDisks(), { name: event.target.closest('.item').dataset.id });
	const data = {
		name: backupDisk.name,
		comment: backupDisk.comment,
		isEnabled: event.target.checked
	};
	backupDiskService.toggleBackupDisk(data);
};

module.addEventListener('switch-changed', toggleBackupDisk);
