import Docker from 'stores/docker';
import User from 'stores/user';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';

const CATEGORY_ORDER = ['Productivity', 'Media', 'Dev', 'Networking', 'System'];

const { subscribe } = createSubscription({
	stores: [
		{
			store: Docker,
			propertyNames: ['configured', 'containers', 'imageUpdates', 'nextcloud']
		},
		{
			store: User,
			propertyNames: ['users']
		}
	],
	attachStore: storeAttach.beforeCallbacks,
	mapState: (properties) => {
		if (_.isNull(properties?.configured) || _.isNull(properties?.containers)) {
			return {
				apps: null
			};
		}
		
		return {
			apps: composeDashboardApps(properties)
		};
	}
});

function composeDashboardApps(properties) {
	let apps = _.map(properties?.configured, (entity) => {
		if (entity.type === 'app') {
			entity.projectContainers = _.orderBy(
				_.filter(properties?.containers, (container) => {
					return container.labels && container.labels['comDockerComposeProject'] === entity.name;
				}),
					['labels.comDockerComposeService'],
					['asc']
			);
			entity.hasUpdates = _.some(properties?.imageUpdates, ({ containerId }) => {
				return _.some(entity.projectContainers, (container) => {
					return container.id === containerId;
				});
			});
			entity.hasNextcloudAppUpdates = (_.toLower(entity.name) === 'nextcloud' && !_.isEmpty(properties?.nextcloud?.appUpdates));
			let activeCount = _.size(_.filter(entity.projectContainers, (container) => { return _.includes(['running', 'restarting'], container.state); }));
			if (activeCount === _.size(entity.projectContainers)) {
				entity.state = 'success'; // All containers are running or restarting
			} else if (activeCount === 0) {
				entity.state = 'danger'; // No containers are running or restarting
			} else {
				entity.state = 'warning'; // Some containers are running/restarting, others are not
			}
			entity.urls = Docker.composeUrlFromLabels(entity.projectContainers);
		}
		return entity;
	});
	if (isAdmin) {
		apps = _.concat(apps, _.map(Docker.groupUnmanagedContainers(properties?.configured, properties?.containers), ({ name, title, containers }) => {
			const activeCount = _.size(_.filter(containers, (container) => { return _.includes(['running', 'restarting'], container.state); }));
			let state = 'warning';
			if (activeCount === _.size(containers)) {
				state = 'success';
			} else if (activeCount === 0) {
				state = 'danger';
			}
			return {
				type: 'app',
				name,
				title,
				icon: null,
				category: 'Unmanaged',
				isUnmanaged: true,
				projectContainers: containers,
				state,
				urls: Docker.composeUrlFromLabels(containers)
			};
		}));
	}
	if (canOpenTerminal(properties?.users)) {
		apps = _.concat(apps, { type: 'terminal', id: 'terminal', category: 'System', order: 0 });
	}
	apps = _.groupBy(apps, 'category');
	const orderedCategoryNames = _.sortBy(_.keys(apps), [
		(categoryName) => {
			const index = _.indexOf(CATEGORY_ORDER, categoryName);
			return index === -1 ? Number.MAX_SAFE_INTEGER : index;
		},
		(categoryName) => {
			return categoryName;
		}
	]);
	return _.pick(apps, orderedCategoryNames);
}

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

const performAction = (data) => {
	Docker.performAction(data);
};

const setOrder = (data) => {
	Docker.setOrder(data);
};

export {
	subscribe,
	performAction,
	setOrder
};
