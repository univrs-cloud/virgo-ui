import peerPartial from 'node/modules/dashboard/partials/peer.html';
import * as peerService from 'node/modules/dashboard/services/peer';

const peerTemplate = _.template(peerPartial);
const container = document.querySelector('#peer');
const typeLabels = { app: 'app', folder: 'folder', backupDisk: 'backup disk' };

/** Adopted and adoptable are shown together — adopting one node does not stop another appearing, and a
 * node that is adopted but no longer advertising is exactly what an operator needs to see. Reachability
 * comes from mDNS rather than a link between the nodes, since avahi already reports a node appearing
 * and disappearing. */
const render = (state) => {
	if (!container) {
		return;
	}

	const system = state.system;
	const adopted = state.peers;
	const externalPeers = state.externalPeers;
	const discovered = state.discovery;
	const jobs = state.jobs || [];
	const replicationProblems = state.replicationProblems;
	morphdom(
		container,
		`<div>${peerTemplate({
			system,
			adopted,
			externalPeers,
			discovered,
			jobs,
			replicationProblems,
			available: _.reject(discovered, (node) => { return _.some(adopted, { id: node.id }); }),
			isVirtualIpConfigured: (!_.isEmpty(system?.virtualIp) || _.some(discovered, (node) => { return Boolean(node?.virtualIp); }))
		})}</div>`,
		{ childrenOnly: true }
	);
};

const composeNotReplicatedList = (items) => {
	const list = _.join(_.map(items, (item) => { return `<li><strong>${_.escape(item.title)}</strong> (${typeLabels[item.type]})</li>`; }), '');
	return `<ul class="my-4">${list}</ul>`;
};

const performActions = (event) => {
	const button = event.target.closest('[data-action]');
	if (!button || !container?.contains(button)) {
		return;
	}

	event.preventDefault();
	const peerId = button.getAttribute('data-peer');
	const actions = {
		adopt: () => { peerService.adoptPeer({ peerId }); },
		remove: async () => {
			const message = (_.some(peerService.getExternalPeers(), { id: peerId }) ? 'Backups between the two nodes will stop.' : 'This node will no longer be adopted. The virtual IP is not affected.');
			if (await confirm(message, { buttons: [{ text: 'Remove node', class: 'btn-solid theme-danger' }] })) {
				peerService.removePeer({ peerId });
			}
		},
		promote: async () => {
			const holder = _.find(peerService.getPeers(), { id: peerId });
			if (!holder) {
				peerService.promoteVirtualIp();
				return;
			}

			const name = `<strong>${_.escape(holder.name || holder.address)}</strong>`;
			const isOnline = _.some(peerService.getDiscovered(), { id: peerId });
			const notReplicated = peerService.getNotReplicatedHere(peerId);
			const warning = (_.isEmpty(notReplicated) ? '<br><br>' : `<br><br>These are not replicated to this node:${composeNotReplicatedList(notReplicated)}Their latest data stays on ${name} and cannot be used until ${name} holds the virtual IP again.<br><br>`);
			const message = (isOnline ? `${name} will stop its apps, folders and backup disks and replicate the latest data to this node. Then this node will take over the virtual IP.${warning}If ${name} does not answer, it will be removed from the cluster and must be adopted again.` : `${name} does not answer. Make sure ${name} is turned off before you continue. This node will take over the virtual IP and ${name} will be removed from the cluster. If it comes back, it must be adopted again.`);
			if (await confirm(message, { buttons: [{ text: 'Take over', class: 'btn-solid theme-danger' }] })) {
				peerService.promoteVirtualIp();
			}
		},
		handover: async () => {
			const notReplicated = peerService.getNotReplicated(peerId);
			const node = _.find(peerService.getPeers(), { id: peerId });
			const name = `<strong>${_.escape(node?.name || node?.address)}</strong>`;
			const warning = (_.isEmpty(notReplicated) ? '' : `<br><br>These are not replicated to ${name}:${composeNotReplicatedList(notReplicated)}Their latest data stays on this node and cannot be used until this node holds the virtual IP again.`);
			const message = `This node will stop its apps, folders and backup disks and replicate the latest data to ${name}. Then ${name} will take over the virtual IP.${warning}`;
			if (await confirm(message, { buttons: [{ text: 'Hand over', class: 'btn-solid theme-danger' }] })) {
				peerService.handoverVirtualIp({ peerId });
			}
		}
	};
	actions[button.getAttribute('data-action')]?.();
};

document.addEventListener('click', performActions, true);
peerService.subscribe([render]);
