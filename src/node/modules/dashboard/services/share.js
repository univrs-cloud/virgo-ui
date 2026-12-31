import Share from 'stores/share';
import Host from 'stores/host';
import { createSubscription, storeAttach } from 'libs/services/module_store_subscription';

const { subscribe } = createSubscription({
	stores: [
		{
			store: Share,
			propertyNames: ['shares']
		},
		{
			store: Host,
			propertyNames: ['system']
		}
	],
	attachStore: storeAttach.beforeCallbacks,
	mapState: (properties) => {
		if (_.isNil(properties?.shares)) {
			return {
				shares: null
			};
		}

		return {
			shares: _.orderBy(
				_.map(properties.shares, (share) => { return { ...share, replicaStatus: composeReplicaStatus(share, properties?.system) }; }),
				[(entity) => { return entity.comment.toLowerCase(); }],
				['asc']
			)
		};
	}
});

function composeReplicaStatus(share, system) {
	if (!isAdmin || _.isUndefined(system?.virtualIp) || system.virtualIp?.holding) {
		return null;
	}

	return (share.hasDataset === false || share.replicaOf === null ? 'not-replicated' : 'replicated');
}

export {
	subscribe
};
