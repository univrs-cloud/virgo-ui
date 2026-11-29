import Host from 'stores/host';

const getSocket = () => {
	return Host.socket;
};

export {
	getSocket
};
