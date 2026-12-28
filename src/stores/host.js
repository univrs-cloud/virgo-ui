import Store from 'stores/store';

const STATS_HISTORY_MS = 60 * 60 * 1000;
const SNAPSHOT_STAMP_PATTERN = /^\d{4}-\d{2}-\d{2}_\d{2}:\d{2}:\d{2}$/;
const HANDOVER_SNAPSHOT_PATTERN = /^switch-over_(\d{4}-\d{2}-\d{2}T\d{2})-(\d{2})-(\d{2})-\d{3}Z$/i;

const parseSnapshotName = (snapshotName) => {
	const [, hour, minute, second] = (_.toString(snapshotName).match(HANDOVER_SNAPSHOT_PATTERN) || []);
	if (hour) {
		return { tier: 'handover', createdAt: Date.parse(`${hour}:${minute}:${second}Z`) };
	}

	const segments = _.split(snapshotName, '_');
	const isUpdate = (_.toLower(_.first(segments)) === 'update');
	const stamp = (isUpdate ? _.tail(segments) : segments.slice(1, -1)).join('_');
	return {
		tier: (isUpdate ? 'update' : _.toLower(_.last(segments))),
		createdAt: (SNAPSHOT_STAMP_PATTERN.test(stamp) ? Date.parse(`${_.replace(stamp, '_', 'T')}Z`) : null)
	};
};

class Host extends Store {
	constructor() {
		const initialState = {
			setupCompleted: null,
			certificate: null,
			system: null,
			configuringNetworkInterface: false,
			reboot: null,
			shutdown: null,
			checkUpdates: false,
			updates: null,
			update: -1,
			rebootRequired: null,
			cpuSensors: null,
			memory: null,
			arc: null,
			stats: null,
			traffic: null,
			discovery: null,
			peers: null,
			externalPeers: null,
			peerRequests: null,
			storage: null,
			importable: null,
			snapshots: null,
			snapshotRules: null,
			replications: null,
			receivedReplications: null,
			drives: null,
			topologies: null,
			services: null,
			firewall: null,
			ups: null,
			time: null
		};
		super({
			namespace: 'host'
		});
		
		this.setState(initialState, 'socket_connect');
		this.trafficWatchers = 0;
		this.isWatchingTraffic = false;
		this.trafficTimer = null;

		this.socket.on('connect', () => {
			if (this.trafficWatchers > 0) {
				this.socket.emit('host:traffic:watch', true);
			}
		});

		this.socket.on('host:setupCompleted', (setupCompleted) => {
			this.setState({ setupCompleted }, 'setup_completed');
		});

		this.socket.on('host:updates:check', (checkUpdates) => {
			this.setState({ checkUpdates }, 'check_updates');
		});

		this.socket.on('host:updates', (updates) => {
			// updates = [{ package: 'samba', version: { installed: '1.0.0', updatableTo: '2.0.0' }, changelog: 'samba (2:2.0.0+dfsg-1) trixie-security; urgency=medium; Mon, 09 Nov 2026 10:12:44 +0100\n\n  * Fix CVE-2026-1234: smbd crash on malformed SMB2 lease break\n  * Fix CVE-2026-1301: winbind leaks credentials in debug logs\n\nsamba (2:1.1.0+dfsg-1) trixie; urgency=medium; Tue, 20 Oct 2026 16:05:01 +0200\n\n  * New upstream release\n  * d/control: drop obsolete python3-crypto dependency' }, { package: 'zfs-linux', version: { installed: '2.3.0', updatableTo: '2.4.4' }, changelog: 'zfs-linux (2.4.4-1) trixie; urgency=medium; Thu, 05 Nov 2026 21:40:12 +0800\n\n  * New upstream release\n    - Faster scrub on large RAIDZ pools\n    - Fix ARC shrinking too aggressively under memory pressure\n  * Support Linux 6.17 kernels' }, { package: 'tzdata', version: { installed: '2026a-1', updatableTo: '2026b-1' } }];
			this.setState({ updates }, 'get_updates');
		});

		this.socket.on('host:update', (update) => {
			// update = { state: 'running', steps: ['Reading package lists...', 'Building dependency tree...', 'Reading state information...', 'Calculating upgrade...', '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'], progress: { stage: 'download', percent: 45 } };
			// update = { state: 'succeeded', isRebootRequired: true, steps: ['Reading package lists...', 'Building dependency tree...', 'Reading state information...', 'Calculating upgrade...', 'The following packages will be upgraded:', '  linux-image-amd64 zfs-dkms zfsutils-linux', '3 upgraded, 1 newly installed, 0 to remove and 0 not upgraded.', 'Setting up linux-image-6.12.57+deb13-amd64 (6.12.57-1) ...', 'Setting up zfs-dkms (2.3.5-1) ...', 'Setting up zfsutils-linux (2.3.5-1) ...'] };
			this.setState({ update }, 'get_update');
		});

		this.socket.on('host:rebootRequired', (rebootRequired) => {
			this.setState({ rebootRequired }, 'get_reboot_required');
		});

		// setTimeout(() => {
		// 	let rebootRequired = [{ reason: 'kernel', running: '6.12.48+deb13-amd64', installed: '6.12.57+deb13-amd64' }, { reason: 'zfs', running: '2.3.4-1', installed: '2.3.5-1' }];
		// 	this.setState({ rebootRequired }, 'get_reboot_required');
		// }, 2000);

		this.socket.on('host:reboot', (reboot) => {
			this.setState({ reboot }, 'get_reboot');
		});

		this.socket.on('host:shutdown', (shutdown) => {
			this.setState({ shutdown }, 'get_shutdown');
		});

		this.socket.on('host:certificate', (certificate) => {
			this.setState({ certificate });
		});
		
		this.socket.on('host:system', (system) => {
			this.setState({ system }, 'get_system');
			this.setState({ 'configuringNetworkInterface': false }, 'set_configuring');
		});

		this.socket.on('host:system:services', (services) => {
			this.setState({ services }, 'get_services');
		});

		this.socket.on('host:firewall', (firewall) => {
			this.setState({ firewall }, 'get_firewall');
		});

		this.socket.on('host:cpu:sensors', (cpuSensors) => {
			this.setState({ cpuSensors }, 'get_cpu_sensors');
		});

		this.socket.on('host:memory', (memory) => {
			this.setState({ memory }, 'get_memory');
		});

		this.socket.on('host:arc', (arc) => {
			this.setState({ arc }, 'get_arc');
		});

		this.socket.on('host:peers', (peers) => {
			this.setState({ peers }, 'get_peers');
		});

		this.socket.on('host:peers:external', (externalPeers) => {
			this.setState({ externalPeers }, 'get_external_peers');
		});

		this.socket.on('host:peer:requests', (peerRequests) => {
			this.setState({ peerRequests }, 'get_peer_requests');
		});

		this.socket.on('host:discovery', (discovery) => {
			this.setState({ discovery }, 'get_discovery');
		});

		this.socket.on('host:stats:history', (stats) => {
			this.setState({ stats }, 'get_stats_history');
		});

		this.socket.on('host:stats', (sample) => {
			const stats = this.getState().stats;
			if (!stats) {
				return;
			}

			const since = sample.time - STATS_HISTORY_MS;
			this.setState({ stats: [..._.filter(stats, (entry) => { return entry.time > since; }), sample] }, 'get_stats');
		});

		this.socket.on('host:traffic', (traffic) => {
			this.setState({ traffic }, 'set_traffic');
		});

		this.socket.on('host:drives', (drives) => {
			this.setState({ drives }, 'get_drives');
		});

		this.socket.on('host:storage:topologies', (topologies) => {
			this.setState({ topologies }, 'get_topologies');
		});

		this.socket.on('host:storage', (storage) => {
			this.setState({ storage }, 'get_storage');
		});

		this.socket.on('host:storage:importable', (importable) => {
			this.setState({ importable }, 'get_importable');
		});

		this.socket.on('host:storage:snapshots', (snapshots) => {
			this.setState({ snapshots: (_.isObject(snapshots) ? _.mapValues(snapshots, (snapshot) => { return { ...snapshot, ...parseSnapshotName(snapshot.snapshotName) }; }) : snapshots) }, 'get_snapshots');
		});

		this.socket.on('host:snapshotRules', (snapshotRules) => {
			this.setState({ snapshotRules }, 'get_snapshot_rules');
		});

		this.socket.on('host:replications', (replications) => {
			this.setState({ replications }, 'get_replications');
		});

		this.socket.on('host:replications:received', (receivedReplications) => {
			this.setState({ receivedReplications }, 'get_received_replications');
		});

		this.socket.on('host:ups', (ups) => {
			this.setState({ ups }, 'get_ups');
		});

		this.socket.on('host:time', (time) => {
			this.setState({ time }, 'get_time');
		});
	}

	updateHostIdentifier(data) {
		this.socket.emit('host:network:identifier:update', data);
	}
	
	updateInterface(data) {
		this.socket.emit('host:network:interface:update', data);
		this.setState({ 'configuringNetworkInterface': true }, 'set_configuring');
	}

	adoptPeer(data) {
		this.socket.emit('host:peer:adopt', data);
	}

	removePeer(data) {
		this.socket.emit('host:peer:remove', data);
	}

	adoptExternalPeer(data) {
		this.socket.emit('host:peer:external:adopt', data);
	}

	acceptPeerRequest(data) {
		this.socket.emit('host:peer:request:accept', data);
	}

	denyPeerRequest(data) {
		this.socket.emit('host:peer:request:deny', data);
	}

	blockPeerRequest(data) {
		this.socket.emit('host:peer:request:block', data);
	}

	promoteVirtualIp() {
		this.socket.emit('host:network:virtualIp:promote');
	}

	handoverVirtualIp(data) {
		this.socket.emit('host:network:virtualIp:handover', data);
	}

	checkUpdates() {
		this.setState({ checkUpdates: true }, 'check_updates');
		this.socket.emit('host:updates:check');
	}

	update() {
		let update = {};
		this.setState({ update }, 'start_update');
		this.socket.emit('host:update');
	}

	completeUpdate() {
		this.socket.emit('host:update:complete');
	}

	reboot() {
		this.socket.emit('host:reboot');
	}

	shutDown() {
		this.socket.emit('host:shutdown');
	}

	completeSetup() {
		this.socket.emit('host:setup:complete');
	}

	fetchImportable() {
		this.socket.emit('host:storage:importable:fetch');
	}

	importPool() {
		this.socket.emit('host:storage:pool:import');
	}

	createPool(data) {
		this.socket.emit('host:storage:pool:create', data);
	}

	expandPool(data) {
		this.socket.emit('host:storage:pool:expand', data);
	}

	replaceDrive(data) {
		this.socket.emit('host:storage:pool:replace', data);
	}

	syncStorage() {
		return this.socket.timeout(30000).emitWithAck('host:storage:fetch');
	}

	installCoreApps() {
		this.socket.emit('host:apps:core:install');
	}

	syncServices() {
		this.setState({ services: null }, 'services_fetch_start');
		return this.socket.timeout(30000).emitWithAck('host:system:services:fetch');
	}

	fetchEarlierServiceLogs() {
		return this.socket.timeout(30000).emitWithAck('host:service:logs:earlier');
	}

	syncFirewall() {
		this.setState({ firewall: null }, 'firewall_fetch_start');
		this.socket.emit('host:firewall:fetch');
	}

	unbanAddress(data) {
		this.socket.emit('host:firewall:unban', data);
	}

	updateArc(data) {
		this.socket.emit('host:arc:update', data);
	}

	performServiceAction(data) {
		this.socket.emit(`host:system:service:${data.action}`, { unit: data.unit });
	}

	watchTraffic(isWatching) {
		this.trafficWatchers = Math.max(this.trafficWatchers + (isWatching ? 1 : -1), 0);
		clearTimeout(this.trafficTimer);
		this.trafficTimer = setTimeout(() => {
			const isNowWatching = (this.trafficWatchers > 0);
			if (isNowWatching === this.isWatchingTraffic) {
				return;
			}

			this.isWatchingTraffic = isNowWatching;
			this.socket.emit('host:traffic:watch', isNowWatching);
		});
	}

	getPeers() {
		return this.getStateProperty('peers');
	}

	getExternalPeers() {
		return this.getStateProperty('externalPeers');
	}

	getDiscovery() {
		return this.getStateProperty('discovery');
	}

	getCertificate() {
		return this.getStateProperty('certificate');
	}

	getSystem() {
		return this.getStateProperty('system');
	}

	getMemory() {
		return this.getStateProperty('memory');
	}

	getArc() {
		return this.getStateProperty('arc');
	}

	getCheckUpdates() {
		return this.getStateProperty('checkUpdates');
	}

	getUpdates() {
		return this.getStateProperty('updates');
	}

	getUpdate() {
		return this.getStateProperty('update');
	}

	getDrives() {
		return this.getStateProperty('drives');
	}

	getTopologies() {
		return this.getStateProperty('topologies');
	}

	getStorage() {
		return this.getStateProperty('storage');
	}

	getImportable() {
		return this.getStateProperty('importable');
	}

	getSnapshots() {
		return this.getStateProperty('snapshots');
	}

	getSnapshotRules() {
		return this.getStateProperty('snapshotRules');
	}

	getReplications() {
		return this.getStateProperty('replications');
	}

	getReceivedReplications() {
		return this.getStateProperty('receivedReplications');
	}

	toggleReplication(data) {
		this.socket.emit('host:replications:toggle', data);
	}

	retryReplication(data) {
		this.socket.emit('host:replications:retry', data);
	}

	deleteReplica(data) {
		this.socket.emit('host:replications:delete', data);
	}

	createSnapshotRule(data) {
		this.socket.emit('host:snapshotRules:create', data);
	}

	updateSnapshotRule(data) {
		this.socket.emit('host:snapshotRules:update', data);
	}

	deleteSnapshotRule(data) {
		this.socket.emit('host:snapshotRules:delete', data);
	}

	getServices() {
		return this.getStateProperty('services');
	}
}

export default new Host();
