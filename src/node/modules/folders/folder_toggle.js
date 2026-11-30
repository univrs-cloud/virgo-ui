import * as folderService from 'node/modules/folders/services/folder';

const module = document.querySelector('#folders');

const toggleFolder = (event) => {
	if (!event.target.classList.contains('share-switch')) {
		return;
	}

	event.detail.target.blur();
	event.target.dataset.pending = 'true';
	const data = {
		name: event.target.closest('.item').dataset.id,
		isEnabled: event.target.checked
	};
	folderService.toggleFolder(data);
};

module.addEventListener('switch-changed', toggleFolder);
