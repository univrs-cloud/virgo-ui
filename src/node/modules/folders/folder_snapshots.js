import * as folderService from 'node/modules/folders/services/folder';

const module = document.querySelector('#folders');

const updateSnapshots = async (event) => {
	const button = event.target.closest('a, u-button');
	if (button?.dataset.action !== 'snapshots') {
		return;
	}

	event.preventDefault();
	const row = button.closest('.item');
	const folder = _.find(folderService.getFolders(), { name: row.dataset.id });
	const mode = button.dataset.mode;
	if (
		mode === 'disabled' &&
		!await confirm(`Are you sure you want to disable snapshots for the folder ${_.escape(folder.comment)}?<br><br>All existing snapshots of this folder will be <strong>permanently deleted</strong> and no new ones will be taken. Without snapshots, files that are deleted, overwritten or encrypted by mistake can no longer be recovered.<br><br>To stop taking new snapshots while keeping the existing ones, pause them instead.`, { buttons: [{ text: 'Yes, disable', class: 'btn-solid theme-danger' }] })
	) {
		return;
	}

	const rule = button.dataset.enableRule;
	const data = {
		name: folder.name,
		mode,
		...(rule && { rule })
	};
	folderService.updateFolderSnapshots(data);
};

const updateSnapshotRule = (event) => {
	const button = event.target.closest('[data-snapshot-rule]');
	const name = button?.closest('.item')?.dataset?.id;
	if (!name) {
		return;
	}

	event.preventDefault();
	const folder = _.find(folderService.getFolders(), { name });
	const rule = button.dataset.snapshotRule;
	if (!folder || _.toLower(folder.snapshotPolicy?.rule) === _.toLower(rule)) {
		return;
	}

	const data = {
		name: folder.name,
		rule
	};
	folderService.updateFolderSnapshots(data);
};

const rollback = async (event) => {
	const button = event.target.closest('[data-rollback-snapshot]');
	const name = button?.closest('.item')?.dataset?.id;
	if (!name) {
		return;
	}

	const folder = _.find(folderService.getFolders(), { name });
	if (!folder) {
		return;
	}

	const date = button.dataset.rollbackDate;
	if (!await confirm(`Are you sure you want to roll back the folder ${_.escape(folder.comment)} to ${date}?<br><br>Its files will be put back as they were on ${date}.<br><br>Everything saved in ${_.escape(folder.comment)} after ${date} will be <strong>permanently lost</strong>, together with the snapshots taken since then.`, { buttons: [{ text: 'Roll back', class: 'btn-solid theme-danger' }], acknowledge: 'I understand this permanently erases data and this cannot be undone' })) {
		return;
	}

	const data = {
		name: folder.name,
		snapshot: button.dataset.rollbackSnapshot
	};
	folderService.rollbackFolder(data);
};

module.addEventListener('click', updateSnapshots);
module.addEventListener('click', updateSnapshotRule);
module.addEventListener('click', rollback);
