import * as terminalService from 'node/modules/dashboard/services/terminal';
import * as windowService from 'node/services/window';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';

const ENDED_MESSAGE = 'The terminal session ended. Press Enter to start a new one.';

const socket = terminalService.getSocket();
const container = document.querySelector('#apps-shortcuts');
let content = null;
let terminal = null;
let fitAddon = null;
let state = 'closed';

const fit = () => {
	if (terminal && content?.clientWidth > 0 && content?.clientHeight > 0) {
		fitAddon.fit();
	}
};

const resizeObserver = new ResizeObserver(fit);

const connect = () => {
	state = 'connecting';
	socket.emit('host:terminal:connect', { cols: terminal.cols, rows: terminal.rows });
};

const end = (message) => {
	state = 'ended';
	terminal.write(`\r\n\x1b[31m${message}\x1b[0m\r\n`);
};

const close = () => {
	if (state === 'live' || state === 'connecting') {
		socket.emit('host:terminal:disconnect');
	}
	resizeObserver.disconnect();
	terminal?.dispose();
	terminal = null;
	fitAddon = null;
	content = null;
	state = 'closed';
};

const start = async () => {
	const item = content.closest('u-window');
	item.addEventListener('window-close', close, { once: true });
	await item.updateComplete;
	if (_.isNull(content)) {
		return;
	}

	fitAddon = new FitAddon();
	terminal = new Terminal({
		fontSize: 12,
		cursorBlink: true,
		cursorStyle: 'bar',
		allowTransparency: true,
		allowProposedApi: true
	});
	terminal.loadAddon(fitAddon);
	terminal.loadAddon(new WebLinksAddon());
	terminal.open(content.querySelector('.wrapper'));
	terminal.onData((data) => {
		if (state === 'live') {
			socket.emit('host:terminal:input', data);
		} else if (state === 'ended' && data === '\r') {
			terminal.reset();
			connect();
		}
	});
	terminal.onResize((size) => {
		if (state === 'live') {
			socket.emit('host:terminal:resize', { cols: size.cols, rows: size.rows });
		}
	});
	fit();
	resizeObserver.observe(content);
	terminal.focus();
	connect();
};

const open = (event) => {
	const link = event.target.closest('.open-terminal');
	if (_.isNull(link)) {
		return;
	}

	event.preventDefault();
	const isNew = _.isNull(content);
	if (isNew) {
		content = document.createElement('div');
		content.className = 'bd-black d-flex flex-column flex-grow-1 min-h-0 py-3 ps-5 pe-1';
		content.innerHTML = '<div class="wrapper flex-grow-1 min-h-0"></div>';
	}
	if (!windowService.open({ label: link.dataset.label, icon: link.dataset.icon, type: 'terminal', content, origin: link.closest('.card').getBoundingClientRect() })) {
		content = null;
		return;
	}

	if (isNew) {
		start();
		return;
	}

	terminal?.focus();
};

socket.on('host:terminal:connected', () => {
	if (state !== 'connecting') {
		return;
	}

	state = 'live';
	fit();
	socket.emit('host:terminal:resize', { cols: terminal.cols, rows: terminal.rows });
	terminal.focus();
});
socket.on('host:terminal:output', (data) => {
	if (state === 'live') {
		terminal.write(data);
	}
});
socket.on('host:terminal:error', (message) => {
	if (state !== 'connecting') {
		return;
	}

	end(`${message} Press Enter to try again.`);
});
socket.on('host:terminal:disconnected', () => {
	if (state === 'live') {
		end(ENDED_MESSAGE);
	}
});
socket.on('disconnect', () => {
	if (state === 'live' || state === 'connecting') {
		end(ENDED_MESSAGE);
	}
});

container.addEventListener('click', open);
