// Smooth scrolling for navigation links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        const target = document.getElementById(this.hash.slice(1));
        if (target) {
            e.preventDefault();
            target.scrollIntoView({
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
                block: 'start'
            });
        }
    });
});

// Add active state to navigation links
const sections = document.querySelectorAll('section[id]');
const navLinks = document.querySelectorAll('.nav-link');

window.addEventListener('scroll', () => {
    let current = '';
    sections.forEach(section => {
        const sectionTop = section.offsetTop;
        const sectionHeight = section.clientHeight;
        if (scrollY >= (sectionTop - 200)) {
            current = section.getAttribute('id');
        }
    });

    navLinks.forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('href') === `#${current}`) {
            link.classList.add('active');
        }
    });
});

// Scroll progress bar (projects)
(() => {
    const bar = document.querySelector('.scroll-progress__bar');
    if (!bar) return;
    const getEl = () => document.scrollingElement || document.documentElement || document.body;
    const getScrollTop = () => getEl().scrollTop || 0;
    const getMaxScroll = () => {
        const el = getEl();
        return Math.max(0, (el.scrollHeight - el.clientHeight));
    };
    const update = () => {
        const top = getScrollTop();
        const max = getMaxScroll();
        const ratio = max > 0 ? Math.min(1, Math.max(0, top / max)) : 0;
        const pct = (ratio * 100);
        bar.style.width = pct + '%';
    };
    let ticking = false;
    window.addEventListener('scroll', () => {
        if (!ticking) {
            window.requestAnimationFrame(() => { update(); ticking = false; });
            ticking = true;
        }
    }, { passive: true });
    window.addEventListener('resize', update);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('popstate', update);
    document.addEventListener('DOMContentLoaded', update);
    window.addEventListener('load', update);
    update();
    // Fallback: periodic update to catch any missed events
    setInterval(update, 200);
})();

// Quick Facts Shuffle Function (disabled - show all items statically)
function shuffleQuickFacts() {
    const factsGrid = document.querySelector('.facts-grid');
    if (!factsGrid) return;
    const factItems = Array.from(factsGrid.querySelectorAll('.fact-item'));
    factItems.forEach(item => {
        item.style.opacity = '1';
        item.style.transform = 'none';
        item.style.transition = 'none';
        item.style.display = 'block';
    });
}

// Disable shuffle timers to keep cards static
const factsGrid = document.querySelector('.facts-grid');
if (factsGrid) {
    // Ensure all are visible once on load
    document.addEventListener('DOMContentLoaded', shuffleQuickFacts);
    window.addEventListener('load', shuffleQuickFacts);
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', function() {
    // Launch each fact independently so stacked facts wait until they are in view.
    const popTargets = document.querySelectorAll('.impact-section, .bella-facts dl > div');
    if (popTargets.length && 'IntersectionObserver' in window) {
        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                const fact = entry.target.closest('.bella-facts');
                if (!entry.isIntersecting || (fact && entry.intersectionRatio < 0.3)) continue;
                entry.target.classList.add('animate');
                observer.unobserve(entry.target);
            }
        }, { threshold: 0.3 });
        popTargets.forEach(target => observer.observe(target));
        document.documentElement.classList.add('motion-ready');
    } else {
        popTargets.forEach(target => target.classList.add('animate'));
    }
}); 
// Lazy loading for optimized images (robust)
document.addEventListener('DOMContentLoaded', function() {
    const images = document.querySelectorAll('img.optimized-image[loading="lazy"]');

    const ensureLoadedClass = (img) => {
        // If already loaded from cache, mark as loaded immediately
        if (img.complete && img.naturalWidth > 0) {
            img.classList.add('loaded');
            return true;
        }
        return false;
    };

    // Optional IO just to nudge browsers that are conservative with lazy assets
    let io = null;
    if ('IntersectionObserver' in window) {
        io = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    io.unobserve(entry.target);
                }
            });
        }, { rootMargin: '200px 0px', threshold: 0.01 });
    }

    images.forEach((img) => {
        // Add listeners once
        img.addEventListener('load', () => img.classList.add('loaded'), { once: true });
        img.addEventListener('error', () => img.classList.add('loaded'), { once: true });

        // If it is already complete (served from cache), mark loaded now
        if (!ensureLoadedClass(img) && io) {
            io.observe(img);
        }
    });
});

// FormSubmit success message handling
document.addEventListener('DOMContentLoaded', function() {
    // Check for success parameter in URL
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('success') === 'true') {
        // Show success message
        const successMessage = document.createElement('div');
        successMessage.innerHTML = `
            <div style="
                position: fixed;
                top: 20px;
                right: 20px;
                background: #4CAF50;
                color: white;
                padding: 15px 20px;
                border-radius: 8px;
                box-shadow: 0 4px 15px rgba(0,0,0,0.2);
                z-index: 1000;
                font-family: Arial, sans-serif;
                animation: slideIn 0.3s ease-out;
            ">
                ✓ Message sent successfully! I'll get back to you soon.
            </div>
            <style>
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
            </style>
        `;
        document.body.appendChild(successMessage);
        
        // Remove success message after 5 seconds
        setTimeout(() => {
            successMessage.remove();
            // Clean up URL
            const newUrl = window.location.href.split('?')[0];
            window.history.replaceState({}, document.title, newUrl);
        }, 5000);
    }
});

// Animate on entry only. The resting layout is visible without JavaScript or observers.
(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const ease = getComputedStyle(document.documentElement).getPropertyValue('--motion-ease').trim();
    const running = new Set();
    const headings = '.section-title, .squiggly-title-wrapper, .bella-letter h1, .contact-section h2';
    const visuals = [
        '.project-card', '.gallery-item', '.bella-portraits figure', '.photo-with-label',
        '.hobby-frame', '.media-block', '.reason-row', '.reason-shared', '.rel-diagram',
        '.project-header :is(img, video, iframe)', '.project-section img:not(.floating-img)',
        '.project-section video', '.project-section iframe', '.next-project-link'
    ].join(',');
    const selector = [
        headings, visuals, '.section-intro', '.filter-btn', '.bella-letter p',
        '.bella-about h2', '.bella-roles article', '.bella-skills li', '.bella-president',
        '.bella-facts dl > div', '.bella-greek p', '.contact-section :is(p, .form-row, button, .icon-btn)',
        '.project-header :is(h1, .project-subtitle, .project-meta, .back-link)',
        '.project-section :is(h2, h3, h4, p, ul, ol:not(.journey), .image-caption)',
        '.metric-card', '.problem-visual-card', '.constraint-card', '.next-card',
        '.journey-step', '.study-nav', '.stage-objective', '.password-gate__button'
    ].join(',');
    const groupsSelector = [
        '.projects-grid', '.gallery-grid', '.media-gallery', '.hobbies-photos',
        '.bella-portraits', '.bella-skills', '.ba-compare', '.paper-gallery',
        '.wizard-gallery', '.kiosk-grid', '.research-grid', '.overview-grid'
    ].join(',');
    const observer = 'IntersectionObserver' in window && Element.prototype.animate
        ? new IntersectionObserver(entries => {
            const groups = new Map();
            for (const {target, isIntersecting} of entries) {
                if (!isIntersecting) continue;
                observer.unobserve(target);
                if (reduced.matches || target.matches(':focus-within')) continue;
                const heading = target.matches(headings);
                const visual = target.matches(visuals);
                const group = target.closest(groupsSelector) || target.parentElement;
                const index = groups.get(group) || 0;
                groups.set(group, index + 1);
                const start = heading
                    ? { opacity: .15, translate: '0 16px', scale: .95, rotate: '-1.5deg' }
                    : { opacity: .2, translate: visual ? '0 22px' : '0 12px', scale: visual ? .97 : 1 };
                // Animate back to the actual resting style, including existing hover effects.
                const animation = target.animate([start, {}], {
                    easing: ease || 'ease-out', duration: heading ? 720 : visual ? 610 : 480,
                    delay: Math.min(index, 4) * (visual ? 90 : 55), fill: 'backwards'
                });
                running.add(animation);
                animation.onfinish = animation.oncancel = () => running.delete(animation);
            }
        }, {rootMargin: '0px 0px -2% 0px'}) : null;

    function videos() {
        document.querySelectorAll('video[autoplay], video[data-motion-paused]').forEach(video => {
            if (reduced.matches && !video.hasAttribute('data-motion-paused')) {
                video.dataset.motionPaused = String(video.controls);
                video.autoplay = false;
                video.pause();
                video.controls = true;
            } else if (!reduced.matches && video.hasAttribute('data-motion-paused')) {
                video.controls = video.dataset.motionPaused === 'true';
                delete video.dataset.motionPaused;
                video.autoplay = true;
                video.play().catch(() => {});
            }
        });
    }
    function register(root) {
        videos();
        if (!observer || !root) return;
        root.querySelectorAll(selector).forEach(el => {
            // Reveal each card or figure as a unit, never its nested parts as well.
            if (el.closest('dialog') || el.parentElement.closest(selector)) return;
            observer.observe(el);
        });
    }
    register(document);
    document.addEventListener('boundary:unlocked', () => register(document.getElementById('boundary-protected-root')));
    reduced.addEventListener('change', () => {
        if (reduced.matches) running.forEach(animation => animation.cancel());
        videos();
    });
})();

// One viewport-sized trail shared by every page. Only run frames while ink remains.
(() => {
    const enabled = matchMedia('(any-pointer: fine) and (prefers-reduced-motion: no-preference)');
    const canvas = document.createElement('canvas');
    canvas.className = 'cursor-trail';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const points = [];
    const lifetime = 500;
    const padding = 4;
    const colors = [getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(), '#F39C12'];
    const cursors = colors.map(color => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><circle cx="6" cy="6" r="5" fill="${color}"/></svg>`;
        return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 6 6, auto`;
    });
    function setInk() {
        ctx.strokeStyle = colors[colorIndex];
        document.documentElement.style.setProperty('--dot-cursor', cursors[colorIndex]);
    }
    let colorIndex = 0;
    let painted = false;
    let target, frame, lastTime, dirty;
    function reset() {
        cancelAnimationFrame(frame);
        frame = target = dirty = null;
        painted = false;
        points.length = 0;
        canvas.width = canvas.height = 0;
    }
    function sizeCanvas() {
        const ratio = Math.min(devicePixelRatio, 2);
        canvas.width = Math.round(canvas.clientWidth * ratio);
        canvas.height = Math.round(canvas.clientHeight * ratio);
        ctx.scale(ratio, ratio);
        setInk();
        ctx.lineWidth = 4;
        ctx.lineJoin = ctx.lineCap = 'round';
    }
    function draw(now) {
        const dt = Math.max(1, Math.min(48, now - lastTime));
        lastTime = now;
        const head = points.at(-1);
        if (target && head) {
            const follow = 1 - Math.exp(-dt / 32);
            const dx = target.x - head.x, dy = target.y - head.y;
            if (Math.hypot(dx, dy) > .5) {
                points.push({ x: head.x + dx * follow, y: head.y + dy * follow, t: now });
            }
        }

        if (dirty) {
            ctx.clearRect(dirty.x, dirty.y, dirty.width, dirty.height);
            dirty = null;
        }
        // Slide the tail along the oldest segment, keeping one solid stroke.
        const cutoff = now - lifetime;
        while (points.length > 1 && points[1].t <= cutoff) points.shift();
        if (points.length === 1 && points[0].t <= cutoff) points.length = 0;
        if (points.length > 1) {
            const [a, b] = points;
            const progress = Math.max(0, cutoff - a.t) / Math.max(1, b.t - a.t);
            ctx.beginPath();
            ctx.moveTo(a.x + (b.x - a.x) * progress, a.y + (b.y - a.y) * progress);
            for (let i = 1; i < points.length - 1; i++) {
                const p = points[i], next = points[i + 1];
                ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
            }
            const end = points.at(-1);
            // Join the smoothed path to the actual cursor hotspot.
            const tip = target || end;
            ctx.quadraticCurveTo(end.x, end.y, tip.x, tip.y);
            ctx.stroke();
            painted = true;
            let left = tip.x, right = tip.x, top = tip.y, bottom = tip.y;
            for (const point of points) {
                left = Math.min(left, point.x);
                right = Math.max(right, point.x);
                top = Math.min(top, point.y);
                bottom = Math.max(bottom, point.y);
            }
            dirty = {
                x: left - padding, y: top - padding,
                width: right - left + 2 * padding, height: bottom - top + 2 * padding
            };
        } else if (!points.length && painted) {
            colorIndex = (colorIndex + 1) % colors.length;
            setInk();
            painted = false;
        }
        frame = points.length ? requestAnimationFrame(draw) : null;
    }
    function move(event) {
        if (event.pointerType === 'touch') return;
        if (!canvas.width) sizeCanvas();
        if (!target) points.length = 0;
        target = { x: event.clientX, y: event.clientY };
        if (!points.length) {
            lastTime = performance.now();
            points.push({ ...target, t: lastTime });
        }
        if (!frame) frame = requestAnimationFrame(draw);
    }
    function leave() {
        target = null;
    }
    function configure() {
        reset();
        if (enabled.matches) {
            setInk();
            document.documentElement.classList.add('dot-cursor');
            document.body.append(canvas);
            document.addEventListener('pointermove', move, { passive: true, capture: true });
            document.documentElement.addEventListener('pointerleave', leave);
        } else {
            document.removeEventListener('pointermove', move, true);
            document.documentElement.removeEventListener('pointerleave', leave);
            document.documentElement.classList.remove('dot-cursor');
            document.documentElement.style.removeProperty('--dot-cursor');
            canvas.remove();
        }
    }
    enabled.addEventListener('change', configure);
    window.addEventListener('resize', reset);
    window.addEventListener('pagehide', reset);
    window.addEventListener('blur', reset);
    configure();
})();
