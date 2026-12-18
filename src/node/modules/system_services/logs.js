import * as serviceService from 'node/modules/system_services/services/service';

const DISCONNECTED_LABEL = 'Disconnected <a href="#" class="reconnect-logs underline-0 hover:underline-80 ms-1">Connect</a>';
const TIMESTAMP_PATTERN = /^([a-z]{3}\s+\d{1,2} \d{2}:\d{2}:\d{2}\.\d+)(?:\s(.*))?$/is;

const socket = serviceService.getSocket();
const module = document.querySelector('#system-services');
let unit = null;
let logsContainer = null;
let logs = null;
let isScrollEventAttached = false;
let shouldScroll = true;
let pendingLines = [];
let flushFrame = null;
let isWatchingLogs = false;
let lineCount = 0;
let firstTime = null;
let lastTime = null;
let hasEarlier = true;
let earlierRequest = null;
let levelCounts = { error: 0, warning: 0, info: 0 };
let levelFilter = '';

const render = (event) => {
	const container = module.querySelector('.details .logs-container');
	if (!isWatchingLogs || !container) {
		return;
	}

	const nextUnit = event.detail?.unit;
	if (nextUnit === unit && container === logsContainer) {
		if (shouldScroll && logs) {
			logs.scrollTop = logs.scrollHeight;
		}
		return;
	}

	restore();
	unit = nextUnit;
	logsContainer = container;
	logsContainer.querySelector('.service .name').textContent = unit;
	reconnect();
};

const restore = () => {
	if (!logsContainer) {
		return;
	}

	clearPendingLines();
	socket.emit('host:service:logs:disconnect');
	resetWindow();
	levelFilter = '';
	renderLevels();
	if (logs) {
		logs.removeEventListener('scroll', shouldScrollEvent);
	}
	logs = null;
	unit = null;
	logsContainer = null;
	isScrollEventAttached = false;
};

const reconnect = (event) => {
	if (event && !event.target.closest('a')?.classList.contains('reconnect-logs')) {
		return;
	}

	event?.preventDefault();
	if (!unit || !logsContainer) {
		return;
	}

	setStatus('Connecting...');
	socket.emit('host:service:logs:connect', unit);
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

const createLine = (html, level = '') => {
	const li = document.createElement('li');
	li.innerHTML = html;
	if (level) {
		li.classList.add(`log-${level}`);
		levelCounts[level]++;
	}
	return li;
};

const appendLine = (html, level = '') => {
	pendingLines.push(createLine(html, level));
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
	const time = (timestamp ? moment(timestamp, 'MMM D HH:mm:ss.SSSSSS') : null);
	if (!time?.isValid()) {
		return;
	}

	if (!firstTime || time.isBefore(firstTime)) {
		firstTime = time;
	}
	if (!lastTime || time.isAfter(lastTime)) {
		lastTime = time;
	}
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
	hasEarlier = true;
	earlierRequest = null;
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

const shouldScrollEvent = () => {
	shouldScroll = (Math.abs(logs.scrollHeight - logs.scrollTop - logs.clientHeight) < 1);
	if (logs.scrollTop < 1) {
		loadEarlier();
	}
};

const loadEarlier = async () => {
	if (!hasEarlier || earlierRequest || !logs) {
		return;
	}

	const request = {};
	earlierRequest = request;
	const loading = createLine('<div class="spinner-border spinner-sm fg-gray-300"></div>');
	loading.classList.add('log-loading', 'justify-content-center', 'py-2');
	logs.prepend(loading);
	let response = null;
	try {
		response = await serviceService.fetchEarlierLogs();
	} catch (error) {
		response = null;
	}
	const anchor = loading.nextElementSibling;
	const anchorTop = anchor?.getBoundingClientRect().top;
	loading.remove();
	if (request !== earlierRequest || !logs) {
		return;
	}

	earlierRequest = null;
	if (!response || response.status === 'failed') {
		return;
	}

	hasEarlier = !response.isComplete;
	const fragment = document.createDocumentFragment();
	_.each(response.lines, (data) => {
		const line = String(data || '');
		trackLine(line);
		fragment.appendChild(createLine(formatLogLine(line), resolveLogLevel(line)));
	});
	logs.prepend(fragment);
	if (anchor) {
		logs.scrollTop += anchor.getBoundingClientRect().top - anchorTop;
	}
	renderWindow();
	renderLevels();
};

const formatLogLine = (data) => {
	const dataStr = String(data || '').trim();
	const [, timestamp = '', content = ''] = dataStr.match(TIMESTAMP_PATTERN) || ['', '', dataStr];
	let formatted = escapeHtml(content);
	formatted = colorizeLogLevels(formatted);
	formatted = colorizeStatusCodes(formatted);
	if (timestamp) {
		return `<span class="log-timestamp">${escapeHtml(timestamp)}</span><span class="log-content">${formatted}</span>`;
	}

	return `<span class="log-content">${formatted}</span>`;
};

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
};

const colorizeLogLevels = (text) => {
	return text.replace(
		/\blevel=(\w+)\b/g,
		(match, level) => {
			const colorClass = level === 'error' ? 'fg-red-500' : level === 'warn' ? 'fg-yellow-400' : level === 'info' ? 'fg-blue-400' : level === 'debug' ? 'fg-gray-300' : '';
			return `<span class="${colorClass}">level=${level}</span>`;
		}
	);
};

const colorizeStatusCodes = (text) => {
	return text.replace(
		/\bstatus_code=(\d+)\b/g,
		(match, code) => {
			const numCode = parseInt(code, 10);
			const colorClass = numCode >= 500 ? 'fg-red-500' : numCode >= 400 ? 'fg-orange-500' : numCode >= 300 ? 'fg-yellow-400' : 'fg-green-500';
			return `<span class="${colorClass}">status_code=${code}</span>`;
		}
	);
};

const escapeHtml = (text) => {
	const div = document.createElement('div');
	div.textContent = text;
	return div.innerHTML;
};

const syncLogs = () => {
	const shouldWatch = (!module.classList.contains('d-none') && document.visibilityState === 'visible');
	if (shouldWatch === isWatchingLogs) {
		return;
	}

	isWatchingLogs = shouldWatch;
	if (!shouldWatch) {
		restore();
		return;
	}

	const item = module.querySelector('.details .item');
	if (item) {
		render({ detail: { unit: item.dataset.unit } });
	}
};

socket.on('host:service:logs:connected', () => {
	// Only a successful connect clears the list, so failed attempts keep accumulating feedback. The
	// stream replays its backlog on every connect, so keeping the old lines would just duplicate them.
	clearPendingLines();
	resetWindow();
	if (resolveLogs()) {
		logs.innerHTML = '';
	}
	setStatus('Live', true);
});

socket.on('host:service:logs:output', (lines) => {
	if (!resolveLogs()) {
		return;
	}

	_.each(lines, (data) => {
		const line = String(data || '');
		trackLine(line);
		appendLine(formatLogLine(line), resolveLogLevel(line));
	});
});

socket.on('host:service:logs:error', (error) => {
	if (!resolveLogs()) {
		return;
	}

	appendLine(`<span class="log-content fg-red-500">${escapeHtml(error?.message || error)}</span>`);
	setStatus(DISCONNECTED_LABEL);
});

socket.on('host:service:logs:disconnected', () => {
	setStatus(DISCONNECTED_LABEL);
});

socket.on('disconnect', () => {
	setStatus(DISCONNECTED_LABEL);
});

socket.on('connect', () => {
	reconnect();
});

module.addEventListener('details:render', render);
module.addEventListener('click', reconnect);
module.addEventListener('click', toggleLevel);
module.addEventListener('details:hide', restore);
new MutationObserver(syncLogs).observe(module, { attributes: true, attributeFilter: ['class'] });
document.addEventListener('visibilitychange', syncLogs);
syncLogs();
