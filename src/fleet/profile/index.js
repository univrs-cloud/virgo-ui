import modulePartial from 'fleet/profile/partials/index.html';
import profilePartial from 'fleet/profile/partials/profile.html';
import * as biometricService from 'fleet/services/biometric';
import * as userService from 'fleet/profile/services/user';

const moduleTemplate = _.template(modulePartial);
const profileTemplate = _.template(profilePartial);
document.querySelector('main .modules').insertAdjacentHTML('beforeend', moduleTemplate());
const module = document.querySelector('#profile');
const container = module.querySelector('.profile');

const render = () => {
	morphdom(
		container,
		profileTemplate({ account, recoveryCodes: userService.getRecoveryCodes(), isInApp: biometricService.isInApp(), moment }),
		{
			// The hints and the passkey/biometric switches are runtime/per-device (browser permission,
			// and whether this device holds a passkey) rather than account state, so they're JS-managed
			// — leave them untouched on re-render.
			onBeforeElUpdated: (fromEl) => {
				return !_.some(['notifications-hint', 'passkey-hint', 'biometric-hint', 'passkey-switch', 'biometric-switch'], (className) => { return fromEl.classList?.contains(className); });
			}
		}
	);
};

render();
window.addEventListener('account-changed', render);
userService.subscribe([render]);

import('fleet/profile/sessions');
import('fleet/profile/profile');
import('fleet/profile/password');
import('fleet/profile/authenticator');
import('fleet/profile/recovery_codes');
if (biometricService.isInApp()) {
	import('fleet/profile/biometric');
} else {
	import('fleet/profile/passkey');
}
import('fleet/profile/notifications');
import('fleet/profile/delete');
