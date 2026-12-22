import sanitizeHtml from 'libs/sanitize_html';

document.body.style.setProperty(
	'--scrollbar-width',
	`${window.innerWidth - document.documentElement.clientWidth}px`
);

bootstrap.Tooltip.Default.container = 'body';
bootstrap.Tooltip.Default.fallbackPlacements = ['top', 'bottom'];
bootstrap.Tooltip.Default.html = true;
bootstrap.Tooltip.Default.sanitizeFn = sanitizeHtml;
bootstrap.Tooltip.Default.selector = '[data-bs-toggle="tooltip"]';
new bootstrap.Tooltip(document.querySelector('body'));

bootstrap.Dialog.Default.backdrop = 'static';
bootstrap.Dialog.Default.keyboard = false;
bootstrap.Dialog.addScrollbar = (modal) => {
	const controller = new AbortController();
	const signal = controller.signal;

	const modalBody = modal.querySelector('.dialog-body');
	modalBody.parentElement.insertAdjacentHTML('beforeend', `<div class="scrollbar"><div class="scrollbar-thumb"></div></div>`);

	const scrollbar = modal.querySelector('.scrollbar');
	const scrollbarThumb = modal.querySelector('.scrollbar-thumb');

	let isDragging = false;
	let startY = 0;
	let startScrollTop = 0;

	updateScrollbar();

	function updateScrollbar() {
		const isScrollable = modalBody.scrollHeight > modalBody.clientHeight;
		modalBody.classList.toggle('has-scrollbar', isScrollable);
		scrollbar.classList.toggle('opacity-100', isScrollable);
		if (!isScrollable) {
			return;
		}

		const scrollPercentage = modalBody.scrollTop / (modalBody.scrollHeight - modalBody.clientHeight);
		const scrollbarHeight = scrollbar.clientHeight;
		const thumbHeight = Math.max(30, (modalBody.clientHeight / modalBody.scrollHeight) * scrollbarHeight);
		const thumbTop = scrollPercentage * (scrollbarHeight - thumbHeight);
		
		scrollbarThumb.style.height = thumbHeight + 'px';
		scrollbarThumb.style.top = thumbTop + 'px';
	}

	const wheelHandler = (event) => {
		if (event.target.closest('.menu')) {
			return;
		}

		if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
			return;
		}

		const inner = event.target.closest('.overflow-auto');
		if (inner && inner !== modalBody && modalBody.contains(inner)) {
			const canScroll = (event.deltaY < 0 ? inner.scrollTop > 0 : inner.scrollTop < inner.scrollHeight - inner.clientHeight);
			if (canScroll) {
				return;
			}
		}

		event.preventDefault();
		modalBody.scrollTop += event.deltaY;
		updateScrollbar();
	};

	const scrollbarClickHandler = (event) => {
		if (event.target === scrollbarThumb) {
			return;
		}
		const rect = scrollbar.getBoundingClientRect();
		const clickY = event.clientY - rect.top;
		const scrollbarHeight = scrollbar.clientHeight;
		const thumbHeight = scrollbarThumb.clientHeight;
		const scrollPercentage = (clickY - thumbHeight / 2) / (scrollbarHeight - thumbHeight);
		modalBody.scrollTop = scrollPercentage * (modalBody.scrollHeight - modalBody.clientHeight);
	};

	const thumbMouseDownHandler = (event) => {
		isDragging = true;
		startY = event.clientY;
		startScrollTop = modalBody.scrollTop;
		scrollbarThumb.classList.add('dragging');
		event.preventDefault();
	};

	const documentMouseMoveHandler = (event) => {
		if (!isDragging) {
			return;
		}
		const deltaY = event.clientY - startY;
		const scrollbarHeight = scrollbar.clientHeight;
		const thumbHeight = scrollbarThumb.clientHeight;
		const scrollRatio = (modalBody.scrollHeight - modalBody.clientHeight) / (scrollbarHeight - thumbHeight);
		modalBody.scrollTop = startScrollTop + (deltaY * scrollRatio);
	};

	const documentMouseUpHandler = () => {
		isDragging = false;
		scrollbarThumb.classList.remove('dragging');
	};

	const resizeObserver = new ResizeObserver(updateScrollbar);
	resizeObserver.observe(modalBody);
	_.each(modalBody.children, (child) => { resizeObserver.observe(child); });
	modalBody.addEventListener('scroll', updateScrollbar, { signal });
	modalBody.addEventListener('wheel', wheelHandler, { signal, passive: false });
	scrollbar.addEventListener('wheel', wheelHandler, { signal, passive: false });
	scrollbar.addEventListener('click', scrollbarClickHandler, { signal });
	scrollbarThumb.addEventListener('mousedown', thumbMouseDownHandler, { signal });
	document.addEventListener('mousemove', documentMouseMoveHandler, { signal });
	document.addEventListener('mouseup', documentMouseUpHandler, { signal });

	modal._cleanupScrollbar = () => {
		controller.abort();
		resizeObserver.disconnect();
		modalBody.classList.remove('has-scrollbar');
		modal.querySelector('.scrollbar')?.remove();
	};
};

document.addEventListener('keydown', (event) => {
	if (_.toLower(event.key) !== 'escape') {
		return;
	}

	const dialogs = document.querySelectorAll('dialog.dialog[open]');
	if (!_.isEmpty(dialogs) && !_.some(dialogs, (dialog) => { return _.toLower(dialog.dataset.bsKeyboard) === 'true'; })) {
		event.preventDefault();
	}
}, true);

document.addEventListener('shown.bs.dialog', (event) => {
	const modal = event.target;
	modal.querySelector('u-input:not([type="hidden"]):not([disabled]):not([readonly])')?.focus(); // focus 1st input after modal is shown
	bootstrap.Dialog.addScrollbar(modal);
});

document.addEventListener('hidden.bs.dialog', (event) => {
	const modal = event.target;
	if (modal._cleanupScrollbar) {
		modal._cleanupScrollbar();
		modal._cleanupScrollbar = null;
	}
});
