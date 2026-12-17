import terminalPartial from 'node/partials/terminal.html';
import * as terminalService from 'node/services/terminal';
import * as powerService from 'node/services/power';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import * as updateMode from 'libs/update_mode';

const MAXIMIZED_KEY = 'terminal:maximized';
const ENDED_MESSAGE = 'The terminal session ended. Press Enter to start a new one.';

const terminalTemplate = _.template(terminalPartial);
const socket = terminalService.getSocket();
document.body.insertAdjacentHTML('beforeend', terminalTemplate());
const drawer = document.body.querySelector(':scope > .terminal-drawer');
const wrapper = drawer.querySelector('.wrapper');
let canOpenTerminal = false;
let terminal = null;
let fitAddon = null;
let state = 'closed';

const getDrawer = () => {
	return bootstrap.Drawer.getOrCreateInstance(drawer, { backdrop: false, scroll: true, keyboard: false });
};

const isMaximized = () => {
	try {
		return localStorage.getItem(MAXIMIZED_KEY) === 'true';
	} catch (error) {
		return false;
	}
};

const setMaximized = (isMaximizedNow) => {
	drawer.classList.toggle('maximized', isMaximizedNow);
	try {
		localStorage.setItem(MAXIMIZED_KEY, String(isMaximizedNow));
	} catch (error) {
		return;
	}
};

const fit = () => {
	if (terminal && wrapper.clientWidth > 0 && wrapper.clientHeight > 0) {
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

const start = () => {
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
	terminal.open(wrapper);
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
	resizeObserver.observe(wrapper);
	connect();
};

const close = () => {
	if (state === 'live' || state === 'connecting') {
		socket.emit('host:terminal:disconnect');
	}
	resizeObserver.disconnect();
	terminal?.dispose();
	terminal = null;
	fitAddon = null;
	state = 'closed';
	getDrawer().hide();
};

const toggle = () => {
	if (drawer.open) {
		getDrawer().hide();
		return;
	}

	drawer.classList.toggle('maximized', isMaximized());
	getDrawer().show();
};

const handleShortcut = (event) => {
	if (!canOpenTerminal || !event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.code !== 'Backquote') {
		return;
	}

	event.preventDefault();
	event.stopPropagation();
	toggle();
};

const handleClick = (event) => {
	if (event.target.closest('.hide-terminal')) {
		getDrawer().hide();
	} else if (event.target.closest('.maximize-terminal')) {
		setMaximized(true);
		terminal?.focus();
	} else if (event.target.closest('.restore-terminal')) {
		setMaximized(false);
		terminal?.focus();
	} else if (event.target.closest('.close-terminal')) {
		close();
	} else {
		return;
	}

	bootstrap.Tooltip.getInstance(event.target.closest('button'))?.hide();
};

const setTerminal = (terminalState) => {
	canOpenTerminal = (terminalState.canOpenTerminal && !updateMode.isActive());
	if (!canOpenTerminal && drawer.open) {
		close();
	}
};

const setPower = (powerState) => {
	if (!powerState.reboot && !powerState.shutdown) {
		return;
	}

	canOpenTerminal = false;
	if (terminal) {
		close();
	}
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

drawer.addEventListener('shown.bs.drawer', () => {
	if (!terminal) {
		start();
	}
	fit();
	terminal.focus();
});
drawer.addEventListener('click', handleClick);
document.addEventListener('keydown', handleShortcut, true);
document.addEventListener('update-mode', () => {
	canOpenTerminal = false;
	if (terminal) {
		close();
	}
});
terminalService.subscribe([setTerminal]);
powerService.subscribe([setPower]);
