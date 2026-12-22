import DOMPurify from 'dompurify';

const sanitizeHtml = (html) => {
	return DOMPurify.sanitize(html, {
		CUSTOM_ELEMENT_HANDLING: {
			tagNameCheck: /^u-/,
			attributeNameCheck: /^(?!on(?!-))/
		},
		FORBID_TAGS: ['style', 'u-window', 'u-window-manager']
	});
};

export default sanitizeHtml;
