import Host from 'stores/host';
import User from 'stores/user';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';

const { subscribe } = createSubscription({
	stores: [
		{
			store: User,
			propertyNames: ['users']
		}
	],
	attachStore: storeAttach.afterCallbacks,
	mapState: (properties) => {
		return {
			canOpenTerminal: canOpenTerminal(properties?.users)
		};
	}
});

function canOpenTerminal(users) {
	if (!isAdmin) {
		return false;
	}
	if (_.toLower(runtimeRole) === 'fleet') {
		return true;
	}

	const user = _.find(users, (user) => { return _.toLower(user.username) === _.toLower(account.user); });
	return !_.isEmpty(user?.shell) && !_.includes(_.toLower(user.shell), 'nologin');
}

const getSocket = () => {
	return Host.socket;
};

export {
	subscribe,
	getSocket
};
