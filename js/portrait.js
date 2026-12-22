const portraitReady = (async () => {
    const portrait = document.querySelector('.intro-portrait, .bella-portraits, .fun-stuff .squiggly-title-wrapper');
    if (!portrait) return;
    const about = portrait.classList.contains('bella-portraits');
    const fun = portrait.classList.contains('squiggly-title-wrapper');
    const files = about ? ['about-doodles', 'tower', 'dollar']
        : fun ? ['fun-doodles'] : ['scallop', 'doodles', 'spiral'];
    const sources = await Promise.all(files.map(async name => {
        const response = await fetch('/images/hero/' + name + '.svg?v=6');
        if (!response.ok) return [];
        const root = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
        return root.id ? [root] : [...root.children];
    }));
    const sketches = sources.flat().map(source => {
        const svg = document.importNode(source, true);
        svg.classList.add('portrait-sketch');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        portrait.append(svg);
        return svg;
    });

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = matchMedia('(any-pointer: fine)');
    function draw(speed = 1) {
        if (reduced.matches || !Element.prototype.animate) return;
        let delay = 0;
        for (const svg of sketches) {
            const mask = svg.querySelector('mask');
            const ink = svg.lastElementChild;
            const strokes = [...mask.children].map(path => ({path, length: path.getTotalLength()}));
            const total = strokes.reduce((sum, s) => sum + s.length, 0);
            ink.setAttribute('mask', 'url(#' + mask.id + ')');
            for (const {path, length} of strokes) {
                path.setAttribute('stroke-dasharray', length + ' ' + (length + 50));
                const duration = 560 * length / total;
                const animation = path.animate([
                    {strokeDashoffset: String(length + 28)},
                    {strokeDashoffset: '0'}
                ], {duration: duration / speed, delay: delay / speed, fill: 'backwards'});
                if (path === mask.lastElementChild) {
                    animation.onfinish = () => ink.removeAttribute('mask');
                }
                delay += duration + 10;
            }
            delay += 80;
        }
    }
    if ((about || fun) && 'IntersectionObserver' in window && !reduced.matches) {
        const observer = new IntersectionObserver(entries => {
            if (!entries.some(entry => entry.isIntersecting)) return;
            observer.disconnect();
            draw();
            sketches.forEach(svg => svg.style.visibility = '');
        });
        sketches.forEach(svg => svg.style.visibility = 'hidden');
        observer.observe(portrait);
    }

    // Use resting centers so the reaction never feeds its own movement back in.
    let centers = [];
    function measure() {
        centers = sketches.map(svg => {
            const style = getComputedStyle(svg);
            return {svg, x: parseFloat(style.left), y: parseFloat(style.top)};
        });
    }
    measure();
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(portrait);
    else window.addEventListener('resize', measure);
    function settle() {
        for (const svg of sketches) svg.style.transform = '';
    }
    function react(event) {
        if (document.documentElement.classList.contains('welcome-active') || event.pointerType === 'touch') return;
        const rect = portrait.getBoundingClientRect();
        const radius = Math.min(fun ? 90 : 135, rect.width * (about ? .32 : .65));
        for (const {svg, x, y} of centers) {
            const dx = rect.left + x - event.clientX;
            const dy = rect.top + y - event.clientY;
            const distance = Math.hypot(dx, dy);
            const strength = Math.max(0, 1 - distance / radius);
            const step = 7 * strength / Math.max(distance, 12);
            svg.style.transform = strength
                ? `translate(${dx * step}px, ${dy * step}px) rotate(${strength * (dx < 0 ? -7 : 7)}deg)`
                : '';
        }
    }
    function motion() {
        settle();
        if (reduced.matches) {
            for (const svg of sketches) {
                svg.style.visibility = '';
                svg.lastElementChild.removeAttribute('mask');
                svg.getAnimations({subtree: true}).forEach(animation => animation.cancel());
            }
        }
        const listen = pointer.matches && !reduced.matches ? 'addEventListener' : 'removeEventListener';
        document[listen]('pointermove', react);
        document[listen]('pointerleave', settle);
        window[listen]('scroll', settle);
        window[listen]('blur', settle);
    }
    reduced.addEventListener('change', motion);
    pointer.addEventListener('change', motion);
    motion();
    return draw;
})().catch(error => console.warn('Portrait sketches unavailable', error));
