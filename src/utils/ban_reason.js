const REASONS = {
	sshd: 'Failed SSH logins',
	'virgo-pairing': 'Blocked by hand',
	custom: 'Blocked by hand',
	dovecot: 'Failed mailbox logins',
	'postfix-sasl': 'Failed sending logins',
	'crowdsecurity/http-crawl-non_statics': 'Opened too many pages too fast',
	'crowdsecurity/http-probing': 'Probed for pages that do not exist',
	'crowdsecurity/http-bad-user-agent': 'Used a known attack tool',
	'ltsich/http-w00tw00t': 'Used a known attack tool',
	'crowdsecurity/http-path-traversal-probing': 'Tried to read files outside the site',
	'crowdsecurity/http-sensitive-files': 'Looked for private files',
	'crowdsecurity/http-sqli-probing': 'Tried to break into a database',
	'crowdsecurity/http-xss-probing': 'Tried to inject scripts',
	'crowdsecurity/http-backdoors-attempts': 'Looked for backdoors',
	'crowdsecurity/http-generic-bf': 'Too many failed logins',
	'crowdsecurity/http-open-proxy': 'Tried to use this node as a proxy',
	'crowdsecurity/http-admin-interface-probing': 'Looked for admin pages',
	'crowdsecurity/http-wordpress-scan': 'Scanned for WordPress',
	'crowdsecurity/http-cve-probing': 'Tried known security holes',
	'crowdsecurity/http-sap-interface-probing': 'Looked for SAP pages',
	'crowdsecurity/http-technology-probing': 'Probed which software runs here'
};

export const banReason = (source, reason) => {
	const key = _.toLower(reason);
	if (REASONS[key]) {
		return REASONS[key];
	}

	if (source !== 'traefik') {
		return reason;
	}

	if (_.startsWith(key, 'manual')) {
		return 'Blocked by hand';
	}

	return (_.includes(key, 'cve') ? 'Tried known security holes' : 'Suspicious requests');
};
