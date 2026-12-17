import Job from 'stores/job';
import Docker from 'stores/docker';
import Host from 'stores/host';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';
import { getPortConflictTip } from 'node/modules/apps/services/port_conflicts';
import { composeReplicationNodes } from 'utils/replication_nodes';

const DEFAULT_NETWORK_INTERFACE_SPEED_BPS = 1_000_000_000;
const FLEET_ZONE = 'univrs.cloud';
const FILTERS_KEY = 'apps:filters';

const { subscribe } = createSubscription({
	stores: [
		{
			store: Job,
			propertyNames: ['jobs']
		},
		{
			store: Docker,
			propertyNames: ['configured', 'containers', 'imageUpdates', 'nextcloud', 'mailserver', 'traefik', 'appsResourceMetrics', 'templates']
		},
		{
			store: Host,
			propertyNames: ['system', 'snapshots', 'snapshotRules', 'discovery', 'peers', 'externalPeers', 'replications', 'receivedReplications']
		}
	],
	filters: {
		jobs: (job) => { return isAppsJob(job) || isReplicationJob(job); }
	},
	attachStore: storeAttach.beforeCallbacks,
	mapState: (properties) => {
		return {
			apps: composeAllApps(properties?.configured, properties?.containers, properties?.appsResourceMetrics, properties?.imageUpdates, properties?.nextcloud?.appUpdates, properties?.snapshots, properties?.templates, Boolean(properties?.system?.virtualIp?.holding)),
			jobs: _.filter(properties?.jobs, isAppsJob),
			nextcloudAppUpdates: properties?.nextcloud?.appUpdates,
			mailserver: sortMailserver(properties?.mailserver),
			traefik: sortTraefik(properties?.traefik, properties?.configured),
			nextcloudAccounts: sortNextcloudAccounts(properties?.nextcloud?.accounts),
			isVirtualIpHolder: Boolean(properties?.system?.virtualIp?.holding)
		};
	}
});

function sortMailserver(mailserver) {
	if (!_.isObject(mailserver)) {
		return mailserver;
	}

	return {
		...mailserver,
		domains: _.orderBy(mailserver.domains, [(domain) => { return _.toLower(domain.name); }], ['asc']),
		accounts: _.orderBy(mailserver.accounts, [(account) => { return _.toLower(account.email); }], ['asc']),
		aliases: _.orderBy(mailserver.aliases, [(alias) => { return _.toLower(alias.address); }], ['asc']),
		bans: _.orderBy(mailserver.bans, ['since', 'ip'], ['desc', 'asc'])
	};
}

function sortTraefik(traefik, configured) {
	if (!_.isObject(traefik)) {
		return traefik;
	}

	const nameUsers = (usedBy) => {
		return _.orderBy(_.map(usedBy, (user) => {
			return { ...user, title: (user.type === 'app' ? (_.find(configured, (entity) => { return _.toLower(entity.name) === _.toLower(user.name); })?.title ?? user.name) : user.name) };
		}), ['type', (user) => { return _.toLower(user.title); }], ['asc', 'asc']);
	};
	return {
		...traefik,
		bans: _.orderBy(_.map(traefik.bans, (ban) => { return { ...ban, targets: nameUsers(ban.targets) }; }), ['since', 'ip'], ['desc', 'asc']),
		certificates: _.orderBy(_.map(traefik.certificates, (certificate) => { return { ...certificate, usedBy: nameUsers(certificate.usedBy) }; }), [(certificate) => { return _.head(certificate.domains); }, 'expiresAt'], ['asc', 'asc']),
		waiting: _.orderBy(_.map(traefik.waiting, (waiting) => { return { ...waiting, usedBy: nameUsers(waiting.usedBy) }; }), ['domain'], ['asc'])
	};
}

function sortNextcloudAccounts(nextcloudAccounts) {
	if (!_.isObject(nextcloudAccounts)) {
		return nextcloudAccounts;
	}

	return {
		...nextcloudAccounts,
		users: _.orderBy(nextcloudAccounts.users, [(user) => { return _.toLower(user.displayName); }, (user) => { return _.toLower(user.id); }], ['asc', 'asc']),
		groups: _.orderBy(nextcloudAccounts.groups, [(group) => { return _.toLower(group.displayName); }], ['asc'])
	};
}

function isAppsJob(job) {
	return _.startsWith(job?.name, 'app');
}

function isReplicationJob(job) {
	return job?.name === 'host:replications:toggle';
}

function isGated(field) {
	const policy = _.toLower(field.auth?.policy);
	if (_.isEmpty(policy) || policy === 'none') {
		return false;
	}

	if (policy === 'optional') {
		return field.auth.default === true;
	}

	return true;
}

function isEditable(template, entity) {
	const system = Host.getSystem();
	const fqdn = _.toLower(system?.osInfo?.fqdn);
	const domainName = _.replace(fqdn, `${_.toLower(system?.osInfo?.hostname)}.`, '');
	const appDomain = (_.toLower(template?.scope) === 'node' ? fqdn : domainName);
	const domain = _.toLower(entity.env?.DOMAIN ?? appDomain);
	const isCertResolverHidden = (domain === appDomain && _.endsWith(domain, `.${FLEET_ZONE}`));
	return _.some(template?.env, (field) => {
		if (field?.editable !== true || isGated(field)) {
			return false;
		}

		return !(_.toLower(field.name) === 'certresolver' && isCertResolverHidden);
	});
}

function findTemplate(templates, name) {
	const appName = _.toLower(name);
	return _.find(templates, (template) => {
		const templateName = _.toLower(template.name);
		return templateName === appName || (template.multiple === true && _.startsWith(appName, `${templateName}-`));
	});
}

function composeUrlTargets(container) {
	const labels = container.labels || {};
	const address = container.networkSettings?.networks?.[labels.traefikDockerNetwork || 'virgo']?.ipAddress;
	if (!address) {
		return {};
	}

	const services = {};
	_.each(labels, (value, key) => {
		const match = key.match(/^traefikHttpServices(.+)LoadbalancerServer(Port|Scheme)$/);
		if (!match) {
			return;
		}

		const service = _.toLower(match[1]);
		services[service] = { ...services[service], [_.toLower(match[2])]: value };
	});
	const exposedPorts = _.uniq(_.map(_.filter(container.ports, (port) => { return _.toLower(port.type) === 'tcp'; }), 'privatePort'));
	const targets = {};
	_.each(labels, (value, key) => {
		if (!_.startsWith(key, 'traefikHttpRouters') || !_.endsWith(key, 'Rule') || !_.isString(value)) {
			return;
		}

		const host = _.get(value.match(/Host\(`([^`]+)`\)/), 1);
		if (!host) {
			return;
		}

		const router = key.slice(0, -'Rule'.length);
		const serviceName = labels[`${router}Service`];
		const service = (serviceName
			? services[_.replace(_.toLower(serviceName), /[^a-z0-9]/g, '')]
			: (_.size(services) === 1 ? _.head(_.values(services)) : null));
		const port = service?.port || (_.size(exposedPorts) === 1 ? _.head(exposedPorts) : null);
		if (!port) {
			return;
		}

		const protocol = (labels[`${router}Entrypoints`] === 'https' ? 'https' : 'http');
		targets[`${protocol}://${host}`] = `${service?.scheme || 'http'}://${address}:${port}`;
	});
	return targets;
}

function composePrivateUrls(container) {
	const labels = container.labels || {};
	return _.compact(_.map(labels, (value, key) => {
		if (!_.startsWith(key, 'traefikHttpRouters') || !_.endsWith(key, 'Rule') || !_.isString(value)) {
			return null;
		}

		const host = _.get(value.match(/Host\(`([^`]+)`\)/), 1);
		const router = key.slice(0, -'Rule'.length);
		if (!host || !_.includes(_.toLower(labels[`${router}Middlewares`]), 'authelia@')) {
			return null;
		}

		const protocol = (labels[`${router}Entrypoints`] === 'https' ? 'https' : 'http');
		return `${protocol}://${host}`;
	}));
}

function composeApps(configured, containers, appsResourceMetrics, imageUpdates, nextcloudAppUpdates, snapshots, templates, isVirtualIpHolder) {
	if (_.isNull(configured) || _.isNull(containers)) {
		return null;
	}

	return _.map(
		_.orderBy(
			_.filter(configured, { type: 'app' }),
			[(entity) => { return entity.title.toLowerCase(); }],
			['asc']
		),
		(entity) => {
			entity.projectContainers = _.orderBy(
				_.filter(containers, (container) => {
					return container.labels && container.labels['comDockerComposeProject'] === entity.name;
				}),
					['labels.comDockerComposeService'],
					['asc']
			);
			entity.hasUpdates = _.some(imageUpdates, ({ containerId }) => {
				return _.some(entity.projectContainers, (container) => {
					return container.id === containerId;
				});
			});
			entity.hasNextcloudAppUpdates = (_.toLower(entity.name) === 'nextcloud' && !_.isEmpty(nextcloudAppUpdates));
			entity.isCustom = _.isObject(entity.custom);
			const template = findTemplate(templates, entity.name);
			entity.isEditable = isEditable(template, entity);
			entity.isNodeScoped = (_.toLower(template?.scope) === 'node');
			entity.isOnThisNode = (isVirtualIpHolder || entity.isNodeScoped);
			entity.isReplicated = (!isVirtualIpHolder && !entity.isNodeScoped && Boolean(entity.replicaOf));
			entity.isNotReplicated = (entity.hasDataset === false || (!isVirtualIpHolder && !entity.isNodeScoped && entity.replicaOf === null));
			const requiredPorts = (entity.isCustom
				? _.flatMap(entity.custom.services, 'ports')
				: template?.ports);
			entity.portConflictTip = getPortConflictTip(requiredPorts, containers, configured, entity.name, 'starting this app');
			entity.projectContainers = _.map(entity.projectContainers, (container) => {
				const service = _.find(entity.custom?.services, { name: container.labels?.comDockerComposeService });
				const servicePorts = (entity.isCustom ? service?.ports : requiredPorts);
				container.portConflictTip = getPortConflictTip(servicePorts, containers, configured, entity.name, `starting ${service?.name || 'this service'}`);
				container.hasUpdates = !_.isEmpty(_.filter(imageUpdates, { containerId: container.id }));
				container.urls = Docker.composeUrlFromLabels([container]);
				container.urlTargets = composeUrlTargets(container);
				container.privateUrls = composePrivateUrls(container);
				return container;
			});
			let activeCount = _.size(_.filter(entity.projectContainers, (container) => { return _.includes(['running', 'restarting'], container.state); }));
			if (activeCount === _.size(entity.projectContainers)) {
				entity.state = 'success'; // All containers are running or restarting
			} else if (activeCount === 0) {
				entity.state = 'danger'; // No containers are running or restarting
			} else {
				entity.state = 'warning'; // Some containers are running/restarting, others are not
			}
			entity.urls = Docker.composeUrlFromLabels(entity.projectContainers);
			entity.privateUrls = _.uniq(_.flatMap(entity.projectContainers, 'privateUrls'));
			entity.resourceMetrics = _.find(appsResourceMetrics, { name: entity.name });
			entity.snapshots = _.filter(_.values(snapshots), (snapshot) => {
				return snapshot.dataset === entity.dataset;
			});
			return entity;
		});
}

function composeUnmanaged(configured, containers, appsResourceMetrics, imageUpdates) {
	if (_.isNull(configured) || _.isNull(containers)) {
		return null;
	}

	return _.map(Docker.groupUnmanagedContainers(configured, containers), ({ name, title, isStack, containers: groupContainers }) => {
		const projectContainers = _.map(groupContainers, (container) => {
			container.hasUpdates = _.some(imageUpdates, { containerId: container.id });
			container.urls = Docker.composeUrlFromLabels([container]);
			container.urlTargets = composeUrlTargets(container);
			container.privateUrls = composePrivateUrls(container);
			return container;
		});
		const activeCount = _.size(_.filter(projectContainers, (container) => { return _.includes(['running', 'restarting'], container.state); }));
		let state = 'warning';
		if (activeCount === _.size(projectContainers)) {
			state = 'success';
		} else if (activeCount === 0) {
			state = 'danger';
		}
		return {
			name,
			title,
			icon: null,
			category: 'Unmanaged',
			isUnmanaged: true,
			isStack,
			isOnThisNode: true,
			composeFile: projectContainers[0].labels?.comDockerComposeProjectConfigFiles || null,
			canBeRemoved: true,
			projectContainers,
			hasUpdates: _.some(projectContainers, 'hasUpdates'),
			state,
			urls: Docker.composeUrlFromLabels(projectContainers),
			privateUrls: _.uniq(_.flatMap(projectContainers, 'privateUrls')),
			resourceMetrics: _.find(appsResourceMetrics, { name }),
			snapshots: []
		};
	});
}

function composeAllApps(configured, containers, appsResourceMetrics, imageUpdates, nextcloudAppUpdates, snapshots, templates, isVirtualIpHolder) {
	const apps = composeApps(configured, containers, appsResourceMetrics, imageUpdates, nextcloudAppUpdates, snapshots, templates, isVirtualIpHolder);
	if (_.isNull(apps)) {
		return null;
	}

	return _.concat(apps, composeUnmanaged(configured, containers, appsResourceMetrics, imageUpdates));
}

const getSocket = () => {
	return Docker.socket;
};

const getJobs = () => {
	return _.filter(Job.getJobs() || [], isAppsJob);
};

const getReplicationJobs = () => {
	return _.filter(Job.getJobs() || [], isReplicationJob);
};

const getApps = () => {
	return composeAllApps(Docker.getConfigured(), Docker.getContainers(), Docker.getAppsResourceMetrics(), Docker.getImageUpdates(), Docker.getNextcloud()?.appUpdates, Host.getSnapshots(), Docker.getTemplates(), Boolean(Host.getSystem()?.virtualIp?.holding));
};

const getNextcloudAppUpdates = () => {
	return Docker.getNextcloud()?.appUpdates;
};

const getNextcloudAccounts = () => {
	return sortNextcloudAccounts(Docker.getNextcloud()?.accounts);
};

const getMailserver = () => {
	return sortMailserver(Docker.getMailserver());
};

const getTraefik = () => {
	return sortTraefik(Docker.getTraefik(), Docker.getConfigured());
};

const getSnapshotRules = () => {
	return Host.getSnapshotRules();
};

const getReplications = () => {
	return Host.getReplications();
};

const getSystem = () => {
	return Host.getSystem();
};

const getReceivedReplications = () => {
	return Host.getReceivedReplications();
};

const toggleReplication = (data) => {
	Host.toggleReplication(data);
};

const getReplicationNodes = () => {
	return composeReplicationNodes(Host.getPeers(), Host.getExternalPeers(), Host.getDiscovery());
};

const getDefaultNetworkInterface = () => {
	return _.find(Host.getSystem()?.networkInterfaces, { default: true });
};

const getNodeAddress = () => {
	const virtualIp = Host.getSystem()?.virtualIp?.address;
	if (virtualIp) {
		return virtualIp;
	}

	return _.find(getDefaultNetworkInterface()?.addrInfo, { family: 'inet' })?.local ?? null;
};

const getDefaultNetworkInterfaceSpeed = () => {
	return ((getDefaultNetworkInterface()?.speed || (DEFAULT_NETWORK_INTERFACE_SPEED_BPS / 1_000_000)) * 1_000_000 / 8);
};

const updateStack = (data) => {
	Docker.updateStack(data);
};

const checkNextcloudAppUpdates = () => {
	Docker.checkNextcloudAppUpdates();
};

const updateNextcloudApps = (data) => {
	Docker.updateNextcloudApps(data);
};

const fetchNextcloudAccounts = () => {
	Docker.fetchNextcloudAccounts();
};

const manageNextcloudAccounts = (action, data) => {
	Docker.manageNextcloudAccounts(action, data);
};

const fetchMailserver = () => {
	Docker.fetchMailserver();
};

const manageMailserver = (action, data) => {
	Docker.manageMailserver(action, data);
};

const fetchTraefik = () => {
	Docker.fetchTraefik();
};

const manageTraefik = (action, data) => {
	Docker.manageTraefik(action, data);
};

const performAppAction = (data) => {
	Docker.performAppAction(data);
};

const performServiceAction = (data) => {
	Docker.performServiceAction(data);
};

const updateSnapshots = (data) => {
	Docker.updateSnapshots(data);
};

const rollback = (data) => {
	Docker.rollback(data);
};

const getFilters = () => {
	let stored = null;
	try {
		stored = JSON.parse(localStorage.getItem(FILTERS_KEY));
	} catch (error) {
		stored = null;
	}
	return {
		category: _.filter(_.castArray(stored?.category ?? []), _.isString),
		status: (_.isString(stored?.status) ? stored.status : ''),
		updates: (_.isString(stored?.updates) ? stored.updates : ''),
		snapshots: (_.isString(stored?.snapshots) ? stored.snapshots : ''),
		replication: (_.isString(stored?.replication) ? stored.replication : '')
	};
};

const setFilters = (filters) => {
	try {
		localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
	} catch (error) {
		return;
	}
};

const watchResourceMetrics = (isWatching) => {
	Docker.watchResourceMetrics(isWatching);
};

export {
	subscribe,
	watchResourceMetrics,
	getSocket,
	getJobs,
	getReplicationJobs,
	getApps,
	getNextcloudAppUpdates,
	getNextcloudAccounts,
	getMailserver,
	getTraefik,
	getSnapshotRules,
	getSystem,
	getReplicationNodes,
	getReplications,
	getReceivedReplications,
	toggleReplication,
	getDefaultNetworkInterface,
	getDefaultNetworkInterfaceSpeed,
	getNodeAddress,
	updateStack,
	checkNextcloudAppUpdates,
	updateNextcloudApps,
	fetchNextcloudAccounts,
	manageNextcloudAccounts,
	fetchMailserver,
	manageMailserver,
	fetchTraefik,
	manageTraefik,
	performAppAction,
	performServiceAction,
	updateSnapshots,
	rollback,
	getFilters,
	setFilters
};
