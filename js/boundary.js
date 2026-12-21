(function () {
    const gate = document.getElementById('boundary-gate');
    const root = document.getElementById('boundary-protected-root');
    const form = document.getElementById('boundary-unlock-form');
    const input = document.getElementById('boundary-password');
    const errorEl = document.getElementById('boundary-error');
    const lightbox = document.getElementById('boundary-lightbox');
    const lightboxImg = document.getElementById('boundary-lightbox-image');
    const lightboxClose = lightbox && lightbox.querySelector('.boundary-lightbox__close');

    if (!gate || !root || !form) return;

    let expiresAt = 0;
    let expiryTimer;

    function lock() {
        closeLightbox();
        root.querySelector('.clip-slot')?.cleanup?.();
        root.querySelector('.clip-dialog[open]')?.close();
        root.querySelectorAll('video').forEach(video => video.pause());
        root.replaceChildren();
        root.hidden = true;
        root.classList.remove('is-revealed');
        gate.hidden = false;
        expiresAt = 0;
        clearTimeout(expiryTimer);
    }

    document.addEventListener('visibilitychange', () => {
        if (expiresAt && Date.now() >= expiresAt) lock();
    });
    window.addEventListener('pagehide', lock);
    window.addEventListener('pageshow', event => {
        if (event.persisted) fetchContent(true).catch(lock);
    });

    function showError(message) {
        errorEl.textContent = message;
        errorEl.hidden = false;
    }

    function hideError() {
        errorEl.hidden = true;
    }

    function revealProtected(html) {
        root.innerHTML = html;
        root.hidden = false;
        gate.hidden = true;
        input.value = '';
        requestAnimationFrame(() => {
            root.classList.add('is-revealed');
        });
        initReveals(root);
        initLightbox(root);
        initClip(root);
        initImages(root);
        document.dispatchEvent(new Event('boundary:unlocked'));
    }

    function initReveals(scope) {
        const els = scope.querySelectorAll('.reveal-on-scroll');
        if (!els.length) return;
        if (!('IntersectionObserver' in window)) {
            els.forEach((el) => el.classList.add('revealed'));
            return;
        }
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('revealed');
                    io.unobserve(entry.target);
                }
            });
        }, { threshold: 0 });
        els.forEach((el) => io.observe(el));
    }

    function openLightbox(img) {
        if (!lightbox || !lightboxImg) return;
        lightboxImg.src = img.currentSrc || img.src;
        lightboxImg.alt = img.alt || '';
        lightbox.showModal();
        document.body.style.overflow = 'hidden';
        lightboxClose.focus();
    }

    function closeLightbox() {
        if (!lightbox || !lightboxImg) return;
        if (!lightbox.open) return;
        lightbox.close();
        lightboxImg.removeAttribute('src');
        document.body.style.overflow = '';
    }

    function initImages(scope) {
        scope.querySelectorAll('img.optimized-image').forEach((img) => {
            const markLoaded = () => img.classList.add('loaded');
            img.addEventListener('load', markLoaded, { once: true });
            img.addEventListener('error', markLoaded, { once: true });
            if (img.complete && img.naturalWidth > 0) markLoaded();
        });
    }

    function initClip(scope) {
        const slot = scope.querySelector('.clip-slot');
        if (!slot) return;
        const player = slot.querySelector('.clip-player');
        const video = player.querySelector('video');
        const toggle = player.querySelector('.clip-toggle');
        const expand = player.querySelector('.clip-expand');
        const dialog = scope.querySelector('.clip-dialog');
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const play = () => video.play().catch(sync);
        function sync() {
            toggle.textContent = video.paused ? 'Play' : 'Pause';
        }
        function applyMotion() {
            video.autoplay = !motion.matches;
            if (motion.matches) video.pause();
            else play();
        }
        video.addEventListener('play', sync);
        video.addEventListener('pause', sync);
        toggle.addEventListener('click', () => video.paused ? play() : video.pause());
        // Keep the same media element and playback position in both views.
        function movePlayer(parent) {
            const playing = !video.paused;
            parent.append(player);
            if (playing) play();
        }
        expand.addEventListener('click', () => {
            dialog.showModal();
            movePlayer(dialog);
        });
        dialog.querySelector('button').addEventListener('click', () => dialog.close());
        dialog.addEventListener('click', event => {
            if (event.target === dialog) dialog.close();
        });
        dialog.addEventListener('close', () => {
            if (!slot.isConnected) return;
            movePlayer(slot);
            expand.focus({ preventScroll: true });
        });
        motion.addEventListener('change', applyMotion);
        slot.cleanup = () => motion.removeEventListener('change', applyMotion);
        applyMotion();
    }

    function initLightbox(scope) {
        scope.querySelectorAll('.media-block img').forEach((img) => {
            img.addEventListener('click', () => openLightbox(img));
            img.setAttribute('role', 'button');
            img.setAttribute('aria-label', 'Enlarge ' + img.alt);
            img.setAttribute('tabindex', '0');
            img.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openLightbox(img);
                }
            });
        });
    }

    async function fetchContent(restore = false) {
        const started = Date.now();
        const res = await fetch('/api/boundary-content' + (restore ? '?restore=1' : ''), {
            method: 'GET',
            credentials: 'same-origin',
            headers: { 'Accept': 'text/html' },
            cache: 'no-store'
        });
        if (res.status !== 200 || !res.headers.get('Content-Type')?.startsWith('text/html')) return false;
        const html = await res.text();
        const remaining = Number(res.headers.get('X-Session-Remaining-Ms')) - (Date.now() - started);
        if (!(remaining > 0)) return false;
        clearTimeout(expiryTimer);
        expiresAt = Date.now() + remaining;
        expiryTimer = setTimeout(lock, remaining);
        const scrollPosition = window.scrollY;
        revealProtected(html);
        const section = location.hash && document.getElementById(location.hash.slice(1));
        if (section && root.contains(section)) {
            section.focus({ preventScroll: true });
            // Wait for the layout and the initial reveal to settle before jumping.
            const jump = () => {
                if (root.contains(section) && location.hash === '#' + section.id) {
                    section.scrollIntoView({ behavior: 'instant', block: 'start' });
                }
            };
            Promise.all([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 550))]).then(jump);
        } else if (!restore) {
            root.querySelector('h2')?.focus({ preventScroll: true });
            window.scrollTo({ top: scrollPosition, behavior: 'instant' });
        }
        return true;
    }

    input.addEventListener('input', hideError);
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        hideError();
        const password = input.value;
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        try {
            const res = await fetch('/api/boundary-unlock', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                cache: 'no-store',
                body: JSON.stringify({ password })
            });
            if (res.status === 401) {
                showError('Incorrect password. Please try again.');
                return;
            }
            if (res.status === 429) {
                showError('Too many attempts. Please try again in 15 minutes.');
                return;
            }
            if (!res.ok) {
                showError('Unable to unlock the project right now. Please try again later.');
                return;
            }
            if (!await fetchContent()) {
                showError('Unable to load the project. Allow cookies for this site and refresh the page.');
            }
        } catch {
            showError('Unable to reach the server. Please refresh the page and try again.');
        } finally {
            button.disabled = false;
        }
    });

    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightbox) {
        lightbox.addEventListener('click', (event) => {
            if (event.target === lightbox) closeLightbox();
        });
    }
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeLightbox();
    });

    fetchContent(true).catch(() => {});
})();
