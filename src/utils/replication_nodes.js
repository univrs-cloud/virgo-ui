const composeReplicationNodes = (peers, externalPeers, discovery) => {
	return [
		..._.map(peers, (peer) => {
			return { id: peer.id, name: (peer.name || peer.address), isExternal: false, isOnline: _.some(discovery, { id: peer.id }) };
		}),
		..._.map(_.filter(externalPeers, { role: 'recipient' }), (peer) => {
			return { id: peer.id, name: (peer.name || peer.address), isExternal: true, isOnline: null };
		})
	];
};

export {
	composeReplicationNodes
};
