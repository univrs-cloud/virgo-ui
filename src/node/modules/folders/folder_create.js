import folderModalPartial from 'node/modules/folders/partials/modals/folder_create.html';
import validUserPartial from 'node/modules/folders/partials/valid_user.html';
import snapshotRuleDetailsPartial from 'node/modules/folders/partials/modals/snapshot_rule_details.html';
import * as folderService from 'node/modules/folders/services/folder';
import * as userService from 'node/modules/folders/services/user';
import * as snapshotService from 'node/snapshots/services/snapshot';

const validUserTemplate = _.template(validUserPartial);
const snapshotRuleDetailsTemplate = _.template(snapshotRuleDetailsPartial);

document.querySelector('body').insertAdjacentHTML('beforeend', folderModalPartial);

const modal = document.querySelector('#folder-create');
const form = modal.querySelector('u-form');
const loading = modal.querySelector('.loading');
const content = modal.querySelector('.content');
const pathSelect = form.querySelector('.path');
const refquota = form.querySelector('.refquota');
const snapshots = form.querySelector('.snapshots');
const snapshotRuleField = form.querySelector('.snapshot-rule-field');
const snapshotRule = form.querySelector('.snapshot-rule');

const snapshotRuleDetails = form.querySelector('.snapshot-rule-details');

const renderSnapshotRuleDetails = () => {
	const rule = _.find(snapshotService.getRules(), (current) => { return _.toLower(current.name) === _.toLower(snapshotRule.value); });
	snapshotRuleDetails.innerHTML = snapshotRuleDetailsTemplate({ rule: rule ?? null });
};

const toggleSnapshotRule = () => {
	snapshotRuleField.classList.toggle('d-none', !!pathSelect.value || !snapshots.checked);
};

const render = async () => {
	const customPaths = await folderService.getCustomPaths();
	const existingPaths = _.map(folderService.getFolders(), 'path');
	const availablePaths = _.filter(customPaths, (path) => { return !existingPaths.includes(path); });

	const options = [{ value: '', label: 'New share', default: true }];
	if (!_.isEmpty(availablePaths)) {
		options.push({
			label: 'Existing paths',
			options: _.map(availablePaths, (path) => { return { value: path, label: path }; })
		});
	}
	pathSelect.options = options;
	refquota.classList.remove('d-none');
	snapshots.classList.remove('d-none');
	const rules = snapshotService.getRules() || [];
	snapshotRule.options = _.map(rules, (rule) => { return { value: rule.name, label: rule.name, content: snapshotRuleDetailsTemplate({ rule }), default: rule.isDefault }; });
	snapshotRule.value = (_.find(rules, 'isDefault') ?? _.first(rules))?.name ?? '';
	renderSnapshotRuleDetails();
	toggleSnapshotRule();

	const users = userService.getUsers();
	const validUsers = form.querySelector('.valid-users');
	validUsers.innerHTML = _.isNull(users) ? '' : _.map(
		_.orderBy(users, ['username'], ['asc']),
		(user) => validUserTemplate({ user, checked: false })
	).join('');
	loading.classList.add('d-none');
	content.classList.remove('d-none');
};

const createFolder = (event) => {
	_.each(form.querySelectorAll('.dialog-footer u-button'), (button) => { button.disabled = true; });
	const data = form.getData();
	const validUsers = Array.from(form.querySelectorAll('.valid-user'))
		.filter((cb) => cb.checked)
		.map((cb) => cb.onValue);
	const isNewShare = !data.path;
	const config = {
		comment: data.comment,
		path: data.path,
		validUsers,
		...(isNewShare && { refquota: Number(data.refquota) * 1024 * 1024 * 1024, snapshots: snapshots.checked }),
		...(isNewShare && snapshots.checked && !_.find(snapshotService.getRules(), { name: data.snapshotRule })?.isDefault && { snapshotRule: data.snapshotRule })
	};
	folderService.createFolder(config);
	bootstrap.Dialog.getInstance(modal)?.hide();
};

const restore = () => {
	form.reset();
	loading.classList.remove('d-none');
	content.classList.add('d-none');
};

form.validation = [
	{
		selector: '.comment',
		rules: {
			isEmpty: `Can't be empty`,
			custom: {
				validate: (value) => {
					const folders = folderService.getFolders() || [];
					const normalizedValue = value?.toString().trim().toLowerCase();
					return !_.some(folders, (folder) => {
						return folder.comment && folder.comment.toString().trim().toLowerCase() === normalizedValue;
					});
				},
				message: `Must be unique`
			}
		}
	},
	{
		selector: '.refquota',
		rules: {
			custom: {
				validate: (value, input, form) => {
					if (form.querySelector('.path').value) {
						return true;
					}

					if (form.validator.isEmpty(value.toString().trim())) {
						return `Can't be empty`;
					}

					if (!form.validator.isInt(value.toString(), { min: 0 })) {
						return `Must be a number`;
					}

					return true;
				}
			}
		}
	}
];

pathSelect.addEventListener('value-changed', () => {
	refquota.classList.toggle('d-none', !!pathSelect.value);
	snapshots.classList.toggle('d-none', !!pathSelect.value);
	toggleSnapshotRule();
});
snapshots.addEventListener('checked-changed', toggleSnapshotRule);
snapshotRule.addEventListener('value-changed', renderSnapshotRuleDetails);
form.querySelector('.manage-rules').addEventListener('click', () => { bootstrap.Dialog.getInstance(modal)?.hide(); });

form.addEventListener('valid', createFolder);
modal.addEventListener('show.bs.dialog', render);
modal.addEventListener('hidden.bs.dialog', restore);
