import Job from 'stores/job';
import Host from 'stores/host';
import Docker from 'stores/docker';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';

const APP_SOURCES = ['mailserver', 'traefik'];

const { subscribe } = createSubscription({
	stores: [
		{
			store: Job,
			propertyNames: ['jobs']
		},
		{
			store: Host,
			propertyNames: ['firewall']
		},
		{
			store: Docker,
			propertyNames: ['configured', 'mailserver', 'traefik']
		}
	],
	filters: {
		jobs: isUnbanJob
	},
	attachStore: storeAttach.beforeCallbacks,
	mapState: (properties) => {
		return {
			bans: composeBans(properties?.firewall, properties?.mailserver, properties?.traefik, properties?.configured),
			sources: _.compact([(_.isObject(properties?.traefik) ? 'traefik' : null), (_.isObject(properties?.mailserver) ? 'mailserver' : null), (_.isArray(properties?.firewall?.jails) ? 'sshd' : null)]),
			jobs: properties?.jobs || []
		};
	}
});

function isUnbanJob(job) {
	return _.startsWith(job?.name, 'host:firewall:unban') || _.includes(APP_SOURCES, job?.data?.config?.name);
}

function composeBans(firewall, mailserver, traefik, configured) {
	if (_.isNil(firewall) && _.isNil(mailserver) && _.isNil(traefik)) {
		return null;
	}

	const hostBans = _.flatMap((_.isArray(firewall?.jails) ? firewall.jails : []), (jail) => {
		return _.map(jail.bans, (ban) => {
			return {
				source: 'host',
				jail: jail.name,
				address: ban.address,
				reasons: [jail.name],
				since: (ban.bannedAt ? ban.bannedAt * 1000 : null),
				until: (ban.expiresAt ? ban.expiresAt * 1000 : null),
				permanent: ban.permanent
			};
		});
	});
	const mailBans = _.map(mailserver?.bans, (ban) => {
		return {
			source: 'mailserver',
			address: ban.ip,
			reasons: ban.jails,
			since: ban.since,
			until: ban.until,
			permanent: (_.isNumber(ban.since) && _.isNull(ban.until))
		};
	});
	const traefikBans = _.map(traefik?.bans, (ban) => {
		return {
			source: 'traefik',
			address: ban.ip,
			reasons: ban.scenarios,
			since: ban.since,
			until: ban.until,
			permanent: false,
			details: {
				..._.pick(ban, ['scenarios', 'country', 'network', 'requests', 'paths', 'methods', 'statuses', 'userAgents', 'cves']),
				targets: _.orderBy(_.map(ban.targets, (target) => {
					return { ...target, title: (target.type === 'app' ? (_.find(configured, (entity) => { return _.toLower(entity.name) === _.toLower(target.name); })?.title ?? target.name) : target.name) };
				}), ['type', (target) => { return _.toLower(target.title); }], ['asc', 'asc'])
			}
		};
	});
	return _.orderBy([...hostBans, ...mailBans, ...traefikBans], [(ban) => { return ban.since || 0; }, 'address'], ['desc', 'asc']);
}

const unban = (ban) => {
	if (ban.source === 'host') {
		Host.unbanAddress({ jail: ban.jail, address: ban.address });
		return;
	}

	if (ban.source === 'mailserver') {
		Docker.manageMailserver('ban:remove', { name: 'mailserver', ip: ban.address });
		return;
	}

	Docker.manageTraefik('ban:remove', { name: 'traefik', ip: ban.address });
};

export {
	subscribe,
	unban
};
