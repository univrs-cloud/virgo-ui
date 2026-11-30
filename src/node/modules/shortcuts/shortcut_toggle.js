import * as shortcutService from 'node/modules/shortcuts/services/shortcut';

const module = document.querySelector('#shortcuts');

const toggleShortcut = (event) => {
	if (!event.target.classList.contains('proxy-switch')) {
		return;
	}

	event.detail.target.blur();
	event.target.dataset.pending = 'true';
	const shortcut = _.find(shortcutService.getShortcuts(), { name: event.target.closest('.item').dataset.name });
	const data = {
		name: shortcut.name,
		title: shortcut.title,
		isEnabled: event.target.checked
	};
	shortcutService.toggleShortcut(data);
};

module.addEventListener('switch-changed', toggleShortcut);
