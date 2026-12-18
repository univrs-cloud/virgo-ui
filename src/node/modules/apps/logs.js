import * as appService from 'node/modules/apps/services/app';

const DISCONNECTED_LABEL = 'Disconnected';
const CONNECT_LINK = '<a href="#" class="reconnect-logs underline-0 hover:underline-80 ms-1">Connect</a>';
const TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2}T\S+)(?:\s(.*))?$/s;

const socket = appService.getSocket();
const module = document.querySelector('#apps');
let containerId = null;
let serviceName = '';
let logsContainer = null;
let logs = null;
let isScrollEventAttached = false;
let shouldScroll = true;
let pendingLines = [];
let flushFrame = null;
let isDisconnected = false;
let lineCount = 0;
let firstTime = null;
let lastTime = null;
let levelCounts = { error: 0, warning: 0, info: 0 };
let levelFilter = '';

const render = (event) => {
	if (!event.target.closest('.open-logs')) {
		return;
	}

	event.preventDefault();
	restore();

	const link = event.target.closest('.open-logs');
	containerId = link.dataset.id;
	let service;
	_.each(appService.getApps(), (app) => {
		service = _.find(app.projectContainers, { id: containerId });
		if (service) {
			return false;
		}
	});
	serviceName = service?.labels?.comDockerComposeService || service?.name || 'unknown';
	const app = link.closest('.item');
	logsContainer = app.querySelector('.logs-container');
	logsContainer.querySelector('.service .name').textContent = serviceName;
	logsContainer.classList.remove('d-none');
	setStatus('Connecting...');
	socket.emit('docker:container:logs:connect', containerId);
};

const closeLogs = (event) => {
	if (!event.target.closest('a')?.classList.contains('close-logs') && !event.target.closest('button')?.classList.contains('compress')) {
		return;
	}

	event.preventDefault();
	restore();
};

const restore = () => {
	if (!logsContainer) {
		return;
	}

	logsContainer.classList.add('d-none');
	resetWindow();
	levelFilter = '';
	renderLevels();
	clearPendingLines();
	socket.emit('docker:container:logs:disconnect');
	if (logs) {
		logs.removeEventListener('scroll', shouldScrollEvent);
	}
	logsContainer.querySelector('ul')?.replaceChildren();
	logsContainer.querySelector('.service .name').textContent = '';
	setStatus('Connecting...');
	logs = null;
	containerId = null;
	serviceName = '';
	logsContainer = null;
	isScrollEventAttached = false;
	isDisconnected = false;
	shouldScroll = true;
};

const reconnect = (event) => {
	if (!event.target.closest('a')?.classList.contains('reconnect-logs')) {
		return;
	}
	
	event.preventDefault();
	if (containerId && logsContainer) {
		isDisconnected = false;
		setStatus('Connecting...');
		socket.emit('docker:container:logs:connect', containerId);
	}
};

const setDisconnected = () => {
	isDisconnected = true;
	syncDisconnected();
};

const syncDisconnected = () => {
	if (!isDisconnected) {
		return;
	}

	const isRunning = _.some(appService.getApps(), (app) => { return _.some(app.projectContainers, { id: containerId, state: 'running' }); });
	const label = (isRunning ? `${DISCONNECTED_LABEL} ${CONNECT_LINK}` : DISCONNECTED_LABEL);
	if (logsContainer?.querySelector('.service small')?.innerHTML.endsWith(label)) {
		return;
	}

	setStatus(label);
};

const restoreOnLeave = () => {
	if (module.classList.contains('d-none')) {
		restore();
	}
};

const setStatus = (label, isLive = false) => {
	const liveIndicator = logsContainer?.querySelector('.service small');
	if (!liveIndicator) {
		return;
	}

	liveIndicator.classList.toggle('fg-green-500', isLive);
	liveIndicator.classList.toggle('fg-gray-300', !isLive);
	liveIndicator.innerHTML = `<i class="icon-radio icon-fw me-1"></i>${label}`;
};

const appendLine = (html, level = '') => {
	const li = document.createElement('li');
	li.innerHTML = html;
	if (level) {
		li.classList.add(`log-${level}`);
		levelCounts[level]++;
	}
	pendingLines.push(li);
	if (_.isNull(flushFrame)) {
		flushFrame = requestAnimationFrame(flushLines);
	}
};

const flushLines = () => {
	flushFrame = null;
	if (!logs) {
		pendingLines = [];
		return;
	}

	const fragment = document.createDocumentFragment();
	for (const li of pendingLines) {
		fragment.appendChild(li);
	}
	pendingLines = [];
	logs.appendChild(fragment);
	if (shouldScroll) {
		logs.scrollTop = logs.scrollHeight;
	}
	renderWindow();
	renderLevels();
};

const trackLine = (line) => {
	lineCount++;
	const [, timestamp] = line.trim().match(TIMESTAMP_PATTERN) || [];
	const time = (timestamp ? moment(timestamp) : null);
	if (!time?.isValid()) {
		return;
	}

	firstTime = (firstTime || time);
	lastTime = time;
};

const renderWindow = () => {
	const logWindow = logsContainer?.querySelector('.log-window');
	if (!logWindow) {
		return;
	}

	const span = (firstTime && lastTime ? lastTime.diff(firstTime) : 0);
	logWindow.hidden = (span < 1000);
	if (logWindow.hidden) {
		return;
	}

	const rate = lineCount / (span / 60000);
	logWindow.querySelector('.log-lines').textContent = lineCount;
	logWindow.querySelector('.log-span').textContent = prettyMilliseconds(span, { secondsDecimalDigits: 0 });
	logWindow.querySelector('.log-rate').textContent = _.round(rate, (rate < 10 ? 1 : 0));
};

const resetWindow = () => {
	lineCount = 0;
	firstTime = null;
	lastTime = null;
	levelCounts = { error: 0, warning: 0, info: 0 };
	renderLevels();
	const logWindow = logsContainer?.querySelector('.log-window');
	if (logWindow) {
		logWindow.hidden = true;
	}
};

const renderLevels = () => {
	if (!logsContainer) {
		return;
	}

	for (const button of logsContainer.querySelectorAll('.log-level')) {
		button.querySelector('.count').textContent = levelCounts[button.dataset.level];
		button.classList.toggle('active', levelFilter === button.dataset.level);
		button.disabled = (levelCounts[button.dataset.level] === 0 && levelFilter !== button.dataset.level);
	}
	const list = logsContainer.querySelector('ul');
	if (levelFilter) {
		list.dataset.level = levelFilter;
	} else {
		delete list.dataset.level;
	}
};

const toggleLevel = (event) => {
	const button = event.target.closest('.log-level');
	if (!button || !logsContainer?.contains(button)) {
		return;
	}

	levelFilter = (levelFilter === button.dataset.level ? '' : button.dataset.level);
	renderLevels();
	if (shouldScroll && logs) {
		logs.scrollTop = logs.scrollHeight;
	}
};

const clearPendingLines = () => {
	if (!_.isNull(flushFrame)) {
		cancelAnimationFrame(flushFrame);
		flushFrame = null;
	}
	pendingLines = [];
};

/** The list is resolved lazily because output or an error can arrive before the stream reports connected. */
const resolveLogs = () => {
	if (!logs && logsContainer) {
		logs = logsContainer.querySelector('ul');
		if (!isScrollEventAttached) {
			logs.addEventListener('scroll', shouldScrollEvent);
			isScrollEventAttached = true;
		}
	}
	return logs;
};

const shouldScrollEvent = (event) => {
	shouldScroll = (Math.abs(logs.scrollHeight - logs.scrollTop - logs.clientHeight) < 1);
}

const formatLogLine = (data) => {
	const dataStr = String(data || '').trim();
	const [, timestamp = '', content = ''] = dataStr.match(TIMESTAMP_PATTERN) || ['', '', dataStr];
	// Color code log levels and status codes
	let formatted = escapeHtml(content);
	formatted = colorizeLogLevels(formatted);
	formatted = colorizeStatusCodes(formatted);
	if (timestamp) {
		return `<span class="log-timestamp">${escapeHtml(timestamp)}</span><span class="log-content">${formatted}</span>`;
	}

	return `<span class="log-content">${formatted}</span>`;
}

const resolveLogLevel = (text) => {
	const match = text.match(/(?:^|[\s\[])(error|fatal|panic|critical|emerg|warn|warning|info|notice)[:\]]|\blevel"?[=:]\s*"?(error|fatal|panic|critical|emerg|warn|warning|info|notice)\b/i);
	const level = _.toLower(match?.[1] || match?.[2] || '');
	if (!level) {
		return '';
	}
	if (_.startsWith(level, 'warn')) {
		return 'warning';
	}
	if (level === 'info' || level === 'notice') {
		return 'info';
	}

	return 'error';
}

const colorizeLogLevels = (text) => {
	return text.replace(
		/\blevel=(\w+)\b/g,
		(match, level) => {
			const colorClass = level === 'error' ? 'fg-red-500' : level === 'warn' ? 'fg-yellow-400' : level === 'info' ? 'fg-blue-400' : level === 'debug' ? 'fg-gray-300' : '';
			return `<span class="${colorClass}">level=${level}</span>`;
		}
	);
}

const colorizeStatusCodes = (text) => {
	return text.replace(
		/\bstatus_code=(\d+)\b/g,
		(match, code) => {
			const numCode = parseInt(code, 10);
			const colorClass = numCode >= 500 ? 'fg-red-500' : numCode >= 400 ? 'fg-orange-500' : numCode >= 300 ? 'fg-yellow-400' : 'fg-green-500';
			return `<span class="${colorClass}">status_code=${code}</span>`;
		}
	);
}

const escapeHtml = (text) => {
	const div = document.createElement('div');
	div.textContent = text;
	return div.innerHTML;
}

socket.on('docker:container:logs:connected', () => {
	// Only a successful connect clears the list, so failed attempts keep accumulating feedback. The
	// stream replays its backlog on every connect, so keeping the old lines would just duplicate them.
	clearPendingLines();
	resetWindow();
	if (resolveLogs()) {
		logs.innerHTML = '';
	}
	isDisconnected = false;
	setStatus('Live', true);
});
socket.on('docker:container:logs:output', (lines) => {
	if (!resolveLogs()) {
		return;
	}

	_.each(lines, (data) => {
		const line = String(data || '');
		trackLine(line);
		appendLine(formatLogLine(line), resolveLogLevel(line));
	});
});
socket.on('docker:container:logs:error', (error) => {
	if (!resolveLogs()) {
		return;
	}

	appendLine(`<span class="log-content fg-red-500">${escapeHtml(error?.message || error)}</span>`);
	setDisconnected();
});
// The stream ending on its own — the container stopped or restarted — as opposed to this browser
// losing the socket.
socket.on('docker:container:logs:disconnected', () => {
	setDisconnected();
});
socket.on('disconnect', () => {
	setDisconnected();
});

module.addEventListener('click', render);
module.addEventListener('click', reconnect);
module.addEventListener('click', closeLogs);
module.addEventListener('click', toggleLevel);
module.addEventListener('details:hide', restore);
new MutationObserver(restoreOnLeave).observe(module, { attributes: true, attributeFilter: ['class'] });
appService.subscribe([syncDisconnected]);
