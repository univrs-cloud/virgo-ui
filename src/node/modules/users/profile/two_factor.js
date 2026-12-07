import QRCode from 'qrcode';
import setupModalPartial from 'node/modules/users/profile/partials/modals/two_factor.html';
import disableModalPartial from 'node/modules/users/profile/partials/modals/two_factor_disable.html';
import * as userService from 'node/modules/users/services/user';

document.body.insertAdjacentHTML('beforeend', setupModalPartial);
document.body.insertAdjacentHTML('beforeend', disableModalPartial);

const module = document.querySelector('#profile');
const setupModal = document.querySelector('#profile-two-factor');
const setupForm = setupModal.querySelector('u-form');
const list = setupForm.querySelector('.recovery-codes');
const disableModal = document.querySelector('#profile-two-factor-disable');
const disableForm = disableModal.querySelector('u-form');
const steps = ['scan-step', 'codes-step'];
let codes = [];

const isTwoFactorOn = () => {
	return _.includes(_.find(userService.getUsers(), { username: account.user })?.groups, 'two-factor');
};

const syncSwitch = () => {
	const toggle = module.querySelector('.two-factor-switch');
	if (toggle) {
		toggle.checked = isTwoFactorOn();
	}
};

const showStep = (name) => {
	_.each(steps, (stepName) => {
		_.each(setupForm.querySelectorAll(`.${stepName}`), (element) => { element.classList.toggle('d-none', stepName !== name); });
	});
	setupForm.validation = (name === 'scan-step' ? [
		{
			selector: '.code',
			rules: {
				isEmpty: `Can't be empty`,
				isLength: {
					min: 6,
					max: 6,
					message: `Must be 6 digits`
				}
			}
		}
	] : []);
};

const begin = async () => {
	try {
		const result = await userService.beginTwoFactor();
		if (result?.status !== 'succeeded') {
			throw new Error(result?.message || 'Could not start setting up two-factor authentication.');
		}

		setupForm.querySelector('.qr').src = await QRCode.toDataURL(result.otpauthUrl, { margin: 1, width: 180 });
		setupForm.querySelector('.secret').textContent = result.secret;
		const input = setupForm.querySelector('.code');
		input?.updateComplete?.then(() => { input.focus(); });
	} catch (error) {
		notifier.add({ title: error.message, type: 'error', duration: 0 });
		bootstrap.Dialog.getInstance(setupModal)?.hide();
	}
};

const verify = async () => {
	const buttons = setupForm.querySelectorAll('.dialog-footer.scan-step u-button');
	_.each(buttons, (button) => { button.disabled = true; });
	try {
		const result = await userService.confirmTwoFactor({ code: setupForm.getData().code });
		if (result?.status !== 'succeeded') {
			throw new Error(result?.message || 'Could not turn on two-factor authentication.');
		}

		codes = result.recoveryCodes || [];
		list.replaceChildren(...codes.map((code) => {
			const item = document.createElement('li');
			item.textContent = code;
			return item;
		}));
		showStep('codes-step');
		notifier.add({ title: 'Two-factor authentication is on.', type: 'success' });
	} catch (error) {
		notifier.add({ title: error.message, type: 'error', duration: 0 });
	}
	_.each(buttons, (button) => { button.disabled = false; });
};

const download = () => {
	const blob = new Blob([`${codes.join('\n')}\n`], { type: 'text/plain' });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = `${location.hostname}-recovery-codes.txt`;
	link.click();
	URL.revokeObjectURL(url);
};

const restoreSetup = () => {
	setupForm.reset();
	codes = [];
	list.replaceChildren();
	setupForm.querySelector('.qr').removeAttribute('src');
	setupForm.querySelector('.secret').textContent = '';
	showStep('scan-step');
	syncSwitch();
};

const disable = async () => {
	const buttons = disableForm.querySelectorAll('.dialog-footer u-button');
	_.each(buttons, (button) => { button.disabled = true; });
	try {
		const result = await userService.disableTwoFactor({ password: disableForm.getData().password });
		if (result?.status !== 'succeeded') {
			throw new Error(result?.message || 'Could not turn off two-factor authentication.');
		}

		notifier.add({ title: 'Two-factor authentication is off.', type: 'success' });
		bootstrap.Dialog.getInstance(disableModal)?.hide();
	} catch (error) {
		notifier.add({ title: error.message, type: 'error', duration: 0 });
	}
	_.each(buttons, (button) => { button.disabled = false; });
};

const restoreDisable = () => {
	disableForm.reset();
	syncSwitch();
};

const renderUsername = (form) => {
	return () => {
		form.querySelector('.title-username').textContent = account.user;
	};
};

const onSwitch = (event) => {
	const toggle = event.target.closest('.two-factor-switch');
	if (!toggle) {
		return;
	}

	bootstrap.Dialog.getOrCreateInstance(toggle.checked ? setupModal : disableModal).show();
};

showStep('scan-step');
disableForm.validation = [
	{
		selector: '.password',
		rules: {
			isEmpty: `Can't be empty`
		}
	}
];
setupForm.addEventListener('valid', verify);
setupForm.querySelector('.download').addEventListener('click', download);
setupModal.addEventListener('show.bs.dialog', renderUsername(setupForm));
setupModal.addEventListener('shown.bs.dialog', begin);
setupModal.addEventListener('hidden.bs.dialog', restoreSetup);
disableForm.addEventListener('valid', disable);
disableModal.addEventListener('show.bs.dialog', renderUsername(disableForm));
disableModal.addEventListener('hidden.bs.dialog', restoreDisable);
module.addEventListener('switch-changed', onSwitch);
