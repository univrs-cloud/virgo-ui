import * as backupDiskService from 'node/modules/time_capsule/services/backup_disk';

const module = document.querySelector('#time-capsule');

const updateSnapshots = async (event) => {
	const button = event.target.closest('a, u-button');
	if (button?.dataset.action !== 'snapshots') {
		return;
	}

	event.preventDefault();
	const row = button.closest('.item');
	const backupDisk = _.find(backupDiskService.getBackupDisks(), { name: row.dataset.id });
	const mode = button.dataset.mode;
	if (
		mode === 'disabled' &&
		!await confirm(`Are you sure you want to disable snapshots for the backup disk ${_.escape(backupDisk.comment)}?<br><br>All existing snapshots of this backup disk will be <strong>permanently deleted</strong> and no new ones will be taken. Without snapshots, backups that are deleted, damaged or encrypted by mistake can no longer be recovered.<br><br>To stop taking new snapshots while keeping the existing ones, pause them instead.`, { buttons: [{ text: 'Yes, disable', class: 'btn-solid theme-danger' }] })
	) {
		return;
	}

	const rule = button.dataset.enableRule;
	const data = {
		name: backupDisk.name,
		mode,
		...(rule && { rule })
	};
	backupDiskService.updateBackupDiskSnapshots(data);
};

const updateSnapshotRule = (event) => {
	const button = event.target.closest('[data-snapshot-rule]');
	const name = button?.closest('.item')?.dataset?.id;
	if (!name) {
		return;
	}

	event.preventDefault();
	const backupDisk = _.find(backupDiskService.getBackupDisks(), { name });
	const rule = button.dataset.snapshotRule;
	if (!backupDisk || _.toLower(backupDisk.snapshotPolicy?.rule) === _.toLower(rule)) {
		return;
	}

	const data = {
		name: backupDisk.name,
		rule
	};
	backupDiskService.updateBackupDiskSnapshots(data);
};

const rollback = async (event) => {
	const button = event.target.closest('[data-rollback-snapshot]');
	const name = button?.closest('.item')?.dataset?.id;
	if (!name) {
		return;
	}

	const backupDisk = _.find(backupDiskService.getBackupDisks(), { name });
	if (!backupDisk) {
		return;
	}

	const date = button.dataset.rollbackDate;
	if (!await confirm(`Are you sure you want to roll back the backup disk ${_.escape(backupDisk.comment)} to ${date}?<br><br>Its backups will be put back as they were on ${date}.<br><br>Everything backed up to ${_.escape(backupDisk.comment)} after ${date} will be <strong>permanently lost</strong>, together with the snapshots taken since then.`, { buttons: [{ text: 'Roll back', class: 'btn-solid theme-danger' }], acknowledge: 'I understand this permanently erases data and this cannot be undone' })) {
		return;
	}

	const data = {
		name: backupDisk.name,
		snapshot: button.dataset.rollbackSnapshot
	};
	backupDiskService.rollbackBackupDisk(data);
};

module.addEventListener('click', updateSnapshots);
module.addEventListener('click', updateSnapshotRule);
module.addEventListener('click', rollback);
