import loginPartial from 'node/partials/login.html';
import * as sessionService from 'node/services/session';

// Written into the shell's own main, which is already the full height of the page, so the card sits in
// the middle of it.
const main = document.querySelector('main');
main.innerHTML = loginPartial;
const form = main.querySelector('#login-password');
const submitButton = form.querySelector('[type="submit"]');
const codeForm = main.querySelector('#login-code');
const recoveryForm = main.querySelector('#login-recovery');
const signOutRow = main.querySelector('.sign-out-row');

/** Where to go once the session exists. A gated app sends its own address along, and it is followed
 * only when it belongs to this node or its cluster: the session covers the node, the apps beneath its
 * name and, on a cluster name, the apps beneath the cluster; anything else arrived in the query string
 * from somewhere we have no business returning to. */
const target = () => {
	try {
		const url = new URL(new URLSearchParams(location.search).get('rd'));
		const labels = _.split(location.hostname, '.');
		const scope = (labels.length >= 4 ? _.join(_.tail(labels), '.') : location.hostname);
		const isThisCluster = (url.hostname === scope || _.endsWith(url.hostname, `.${scope}`));
		if (url.protocol === 'https:' && isThisCluster) {
			return url.href;
		}
	} catch (error) {
		// No address, or not one at all — the node's own page is always somewhere to land.
	}

	return '/';
};

// The whole page is replaced on success rather than routed: signing in changes what this browser is
// allowed to see, and the shell decides that as it loads.
const signIn = async (event) => {
	const data = form.getData();
	submitButton.loading();
	const { isAuthenticated, isCodeRequired } = await sessionService.login({
		username: data.username,
		password: data.password,
		keepMeLoggedIn: Boolean(data.keepMeLoggedIn)
	});
	if (!isAuthenticated) {
		submitButton.reset();
		notifier.add({ title: 'Incorrect username or password.', type: 'error', duration: 0 });
		form.querySelector('.password').value = '';
		form.querySelector('.password').focus();
		return;
	}

	if (isCodeRequired) {
		form.classList.add('d-none');
		signOutRow.classList.remove('d-none');
		show(codeForm);
		return;
	}

	location.replace(target());
};

const show = (shown) => {
	_.each([codeForm, recoveryForm], (step) => {
		step.reset();
		step.classList.toggle('d-none', step !== shown);
	});
	const input = shown.querySelector('.code, .recovery-code');
	input?.updateComplete?.then(() => { input.focus(); });
};

const verify = (step) => {
	return async () => {
		const button = step.querySelector('[type="submit"]');
		button.loading();
		if (!await sessionService.verifyCode(step.getData())) {
			button.reset();
			notifier.add({ title: 'That code is not valid.', type: 'error', duration: 0 });
			return;
		}

		location.replace(target());
	};
};

const toggle = (shown) => {
	return (event) => {
		event.preventDefault();
		show(shown);
	};
};

const signOut = async (event) => {
	event.preventDefault();
	await sessionService.logout();
	location.reload();
};

form.validation = [
	{
		selector: '.username',
		rules: {
			isEmpty: `Can't be empty`
		}
	},
	{
		selector: '.password',
		rules: {
			isEmpty: `Can't be empty`
		}
	}
];
form.addEventListener('valid', signIn);
codeForm.validation = [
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
];
recoveryForm.validation = [
	{
		selector: '.recovery-code',
		rules: {
			isEmpty: `Can't be empty`
		}
	}
];
codeForm.addEventListener('valid', verify(codeForm));
recoveryForm.addEventListener('valid', verify(recoveryForm));
main.querySelector('.show-recovery').addEventListener('click', toggle(recoveryForm));
main.querySelector('.show-code').addEventListener('click', toggle(codeForm));
_.each(main.querySelectorAll('.show-recovery, .show-code'), (link) => {
	link.addEventListener('mousedown', (event) => { event.preventDefault(); });
});
main.querySelector('.sign-out').addEventListener('click', signOut);
const username = form.querySelector('.username');
username?.updateComplete?.then(() => { username.focus(); });
