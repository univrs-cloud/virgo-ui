import Docker from 'stores/docker';
import Host from 'stores/host';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';

const CATEGORY_ORDER = ['Productivity', 'Media', 'Dev', 'Networking', 'System'];

const { subscribe } = createSubscription({
	stores: [
		{
			store: Docker,
			propertyNames: ['configured', 'containers', 'imageUpdates', 'nextcloud', 'templates']
		},
		{
			store: Host,
			propertyNames: ['system']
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

function findTemplate(templates, name) {
	const appName = _.toLower(name);
	return _.find(templates, (template) => {
		const templateName = _.toLower(template.name);
		return templateName === appName || (template.multiple === true && _.startsWith(appName, `${templateName}-`));
	});
}

function composeReplicaStatus(app, templates, system) {
	if (!isAdmin || _.isNull(templates) || _.isUndefined(system?.virtualIp) || system.virtualIp?.holding) {
		return null;
	}

	if (_.toLower(findTemplate(templates, app.name)?.scope) === 'node') {
		return (app.hasDataset === false ? 'not-replicated' : null);
	}

	return (app.hasDataset === false || app.replicaOf === null ? 'not-replicated' : 'replicated');
}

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
			entity.replicaStatus = composeReplicaStatus(entity, properties?.templates, properties?.system);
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
