import Store from 'stores/store';

class User extends Store {
	constructor() {
		const initialState = {
			users: null,
			sessions: null,
			twoFactor: null,
			userRole: null
		};
		super({
			namespace: 'user'
		});
		
		this.setState(initialState, 'socket_connect');

		this.socket.on('users', (users) => {
			this.setState({ users }, 'get_users');
		});

		this.socket.on('user:sessions', (sessions) => {
			this.setState({ sessions }, 'get_sessions');
		});

		this.socket.on('user:two-factor', (twoFactor) => {
			this.setState({ twoFactor }, 'get_two_factor');
		});

		this.socket.on('user:role', (role) => {
			this.setState({ userRole: role }, 'get_user_role');
		});
	}

	getUsers() {
		return this.getStateProperty('users');
	}

	createUser(data) {
		this.socket.emit('user:create', data);
	}

	updateUser(data) {
		this.socket.emit('user:update', data);
	}

	deleteUser(data) {
		this.socket.emit('user:delete', data);
	}

	lockUser(data) {
		this.socket.emit('user:lock', data);
	}

	unlockUser(data) {
		this.socket.emit('user:unlock', data);
	}

	changePassword(data) {
		this.socket.emit('user:password', data);
	}

	getSessions() {
		return this.getStateProperty('sessions');
	}

	listSessions() {
		return this.socket.timeout(10000).emitWithAck('user:sessions:list', {});
	}

	revokeSession(data) {
		return this.socket.timeout(10000).emitWithAck('user:sessions:revoke', data);
	}

	revokeAllSessions(data) {
		return this.socket.timeout(10000).emitWithAck('user:sessions:revoke-all', data);
	}

	getTwoFactor() {
		return this.getStateProperty('twoFactor');
	}

	beginTwoFactor() {
		return this.socket.timeout(10000).emitWithAck('user:two-factor:begin', {});
	}

	changeAuthenticator(data) {
		return this.socket.timeout(30000).emitWithAck('user:two-factor:change', data);
	}

	confirmTwoFactor(data) {
		return this.socket.timeout(30000).emitWithAck('user:two-factor:confirm', data);
	}

	disableTwoFactor(data) {
		return this.socket.timeout(30000).emitWithAck('user:two-factor:disable', data);
	}

	regenerateRecoveryCodes(data) {
		return this.socket.timeout(30000).emitWithAck('user:two-factor:recovery-codes', data);
	}
}

export default new User();
