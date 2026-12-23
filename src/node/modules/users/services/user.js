import Job from 'stores/job';
import Host from 'stores/host';
import Share from 'stores/share';
import User from 'stores/user';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';

const FILTERS_KEY = 'users:filters';

const { subscribe } = createSubscription({
	stores: [
		{
			store: Job,
			propertyNames: ['jobs']
		},
		{
			store: Host,
			propertyNames: ['system']
		},
		{
			store: Share,
			propertyNames: ['shares']
		},
		{
			store: User,
			propertyNames: ['users', 'sessions', 'twoFactor']
		}
	],
	filters: {
		jobs: isUsersJob
	},
	attachStore: storeAttach.beforeCallbacks,
	mapState: (properties) => {
		return {
			users: normalizeUsers(properties?.users, properties?.shares),
			sessions: properties?.sessions || [],
			twoFactor: properties?.twoFactor || null,
			jobs: properties?.jobs || [],
			isVirtualIpHolder: Boolean(properties?.system?.virtualIp?.holding)
		};
	}
});

function isUsersJob(job) {
	return _.startsWith(job?.name, 'user');
}

function normalizeUsers(users, shares) {
	if (_.isNull(users)) {
		return null;
	}

	return _.map(users, (user) => {
		user.shares = _.map(_.filter(shares, (share) => {
			return _.some(share.validUsers, (validUser) => { return _.toLower(validUser) === _.toLower(user.username); });
		}), (share) => {
			return { comment: share.comment, isBackupDisk: share.isBackupDisk };
		});
		user.groups = _.sortBy(_.map(user.groups, (group) => {
			if (typeof group === 'string') {
				return group;
			}

			return group.groupname;
		}));
		return user;
	});
}

const getJobs = () => {
	return _.filter(Job.getJobs() || [], isUsersJob);
};

const getSystem = () => {
	return Host.getSystem();
};

const getUsers = () => {
	return normalizeUsers(User.getUsers(), Share.getShares());
};

const getSessions = () => {
	return User.getSessions() || [];
};

const getFilters = () => {
	let stored = null;
	try {
		stored = JSON.parse(localStorage.getItem(FILTERS_KEY));
	} catch (error) {
		stored = null;
	}
	return {
		state: (_.isArray(stored?.state) ? stored.state : []),
		twoFactor: (_.isArray(stored?.twoFactor) ? stored.twoFactor : []),
		shell: (_.isArray(stored?.shell) ? stored.shell : []),
		sessions: (_.isArray(stored?.sessions) ? stored.sessions : [])
	};
};

const setFilters = (filters) => {
	try {
		localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
	} catch (error) {
		return;
	}
};

const listSessions = () => {
	return User.listSessions();
};

const revokeSession = (data) => {
	return User.revokeSession(data);
};

const revokeAllSessions = (data) => {
	return User.revokeAllSessions(data);
};

const beginTwoFactor = () => {
	return User.beginTwoFactor();
};

const changeAuthenticator = (data) => {
	return User.changeAuthenticator(data);
};

const confirmTwoFactor = (data) => {
	return User.confirmTwoFactor(data);
};

const disableTwoFactor = (data) => {
	return User.disableTwoFactor(data);
};

const regenerateRecoveryCodes = (data) => {
	return User.regenerateRecoveryCodes(data);
};

const createUser = (data) => {
	User.createUser(data);
};

const updateUser = (data) => {
	User.updateUser(data);
};

const deleteUser = (data) => {
	User.deleteUser(data);
};

const lockUser = (data) => {
	User.lockUser(data);
};

const unlockUser = (data) => {
	User.unlockUser(data);
};

const changePassword = (data) => {
	User.changePassword(data);
};

export {
	subscribe,
	getJobs,
	getSystem,
	getUsers,
	getSessions,
	getFilters,
	setFilters,
	listSessions,
	revokeSession,
	revokeAllSessions,
	beginTwoFactor,
	changeAuthenticator,
	confirmTwoFactor,
	disableTwoFactor,
	regenerateRecoveryCodes,
	createUser,
	updateUser,
	deleteUser,
	lockUser,
	unlockUser,
	changePassword
};
