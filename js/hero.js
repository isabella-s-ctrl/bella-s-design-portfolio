(async () => {
    const root = document.documentElement;
    const hero = document.querySelector('.hero');
    const title = hero.querySelector('.intro-title');
    const toggle = hero.querySelector('.intro-toggle');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    if (typeof heroStrokes === 'undefined') return;

    // Use the traced artwork bounds for positioning the original pen paths.
    const names = ['hello', 'introduction', 'making', 'finding', 'asking', 'figuring', 'creating'];
    const heroInk = await Promise.all(names.map(async name => {
        const response = await fetch('/images/hero/' + name + '.svg');
        if (!response.ok) throw new Error('Missing handwriting: ' + name);
        const doc = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
        const [left, top, width] = doc.documentElement.getAttribute('viewBox').split(' ').map(Number);
        return {left, top, width};
    }));

    function svg(tag, attrs) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
        return el;
    }
    const sheet = svg('svg', {class: 'intro-writing greeting', 'aria-hidden': true});
    const sentence = document.createElement('span');
    sentence.className = 'intro-sentence';
    const prefix = svg('svg', {class: 'intro-writing', 'aria-hidden': true});
    const rotation = svg('svg', {class: 'intro-writing', 'aria-hidden': true});
    sentence.append(prefix, rotation);

    // Round the sampled pen trajectory without moving the stroke endpoints.
    function penPath(points) {
        const p = points.split(' ').map(Number);
        let d = 'M' + p[0] + ' ' + p[1];
        for (let i = 2; i < p.length - 2; i += 2) {
            d += 'Q' + p[i] + ' ' + p[i + 1] + ' ' +
                (p[i] + p[i + 2]) / 2 + ' ' + (p[i + 1] + p[i + 3]) / 2;
        }
        return d + 'L' + p.at(-2) + ' ' + p.at(-1);
    }

    function line(id, canvas, targetMs) {
        const {left} = heroInk[id];
        const group = svg('g', {
            transform: `translate(${-left} 0)`,
            class: id > 1 ? 'blue-ink' : ''
        });
        canvas.append(group);
        const strokes = [];
        const letters = [];
        let gap = id === 1 ? 160 : 0;
        // Move each word as a unit to preserve the pen paths and letter spacing.
        let offset = 0;
        const offsets = heroStrokes[id].split('\n\n').map((word, index) => {
            const xs = word.match(/\d+/g).map(Number).filter((_, i) => i % 2 === 0);
            const shift = left + offset - Math.min(...xs);
            const space = id === 0 && index === 0 ? 104 : wordGap;
            offset += Math.max(...xs) - Math.min(...xs) + space;
            return shift;
        });
        let word = 0;
        for (const letter of heroStrokes[id].split('\n')) {
            if (!letter) { word++; gap = 85; continue; }
            const glyph = svg('g', {});
            group.append(glyph);
            letters.push(glyph);
            for (const points of letter.split('/')) {
                const path = svg('path', {
                    d: penPath(points), transform: 'translate(' + offsets[word] + ' 0)', visibility: 'hidden', pathLength: 1,
                    'vector-effect': 'non-scaling-stroke', 'stroke-dasharray': '1 2'
                });
                glyph.append(path);
                const length = path.getTotalLength();
                const rhythm = 1 + .12 * Math.sin(strokes.length * 2.3 + id);
                const duration = 34 + length * .39 * rhythm;
                strokes.push({path, duration, gap});
                gap = 24;
            }
            gap = 31;
        }
        if (targetMs) {
            const total = strokes.reduce((sum, s) => sum + s.duration + s.gap, 0);
            for (const stroke of strokes) {
                stroke.duration *= targetMs / total;
                stroke.gap *= targetMs / total;
            }
        }
        return {strokes, letters, group};
    }
    const wordGap = 64;
    const greeting = line(0, sheet);
    const intro = line(1, prefix, 850);
    const phrases = [2, 3, 6, 5, 4].map(id => line(id, rotation, 650).strokes);
    const permanent = intro.strokes;

    let index = 0, active = permanent, cursor = 0, elapsed = 0;
    let paused = false, frame, last, holdUntil, holdRemaining = 0, timer;
    function paint(stroke, fraction) {
        stroke.path.setAttribute('stroke-dashoffset', 1 - fraction);
        stroke.path.setAttribute('visibility', 'visible');
    }
    function nextPhrase() {
        if (active !== permanent) {
            for (const {path} of active) path.setAttribute('visibility', 'hidden');
            index = (index + 1) % phrases.length;
        }
        active = phrases[index];
        cursor = elapsed = holdRemaining = 0;
        last = undefined;
        frame = requestAnimationFrame(write);
    }
    function hold(ms) {
        holdRemaining = ms;
        holdUntil = performance.now() + ms;
        timer = setTimeout(nextPhrase, ms);
    }
    function write(now) {
        elapsed += last === undefined ? 0 : now - last;
        last = now;
        // Consume all strokes due this frame, including short dots and crossbars.
        while (elapsed >= active[cursor].gap) {
            const stroke = active[cursor];
            const progress = Math.min(1, (elapsed - stroke.gap) / stroke.duration);
            paint(stroke, progress - .055 * Math.sin(2 * Math.PI * progress));
            if (progress < 1) break;
            elapsed -= stroke.duration + stroke.gap;
            if (++cursor === active.length) {
                hold(active === permanent ? 75 : 2500);
                return;
            }
        }
        frame = requestAnimationFrame(write);
    }
    function sync() {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        last = undefined;
        toggle.hidden = reduce.matches;
        toggle.textContent = paused ? 'Resume headline' : 'Pause headline';
        if (reduce.matches) {
            permanent.forEach(stroke => paint(stroke, 1));
            if (active === permanent) active = phrases[index];
            active.forEach(stroke => paint(stroke, 1));
            cursor = active.length;
            holdRemaining = 2500;
        } else if (!paused && !document.hidden) {
            if (cursor === active.length) hold(holdRemaining);
            else frame = requestAnimationFrame(write);
        } else if (cursor === active.length && holdUntil) {
            holdRemaining = Math.max(0, holdUntil - performance.now());
            holdUntil = undefined;
        }
    }
    function toggleWriting() {
        if (reduce.matches) return;
        paused = !paused;
        sync();
    }
    title.setAttribute('aria-label', title.textContent.trim().replace(/\s+/g, ' '));
    title.append(sheet, sentence);
    // Measure all phrases together so the baseline and reserved width never change.
    const g = sheet.getBBox();
    sheet.setAttribute('viewBox', `-12 ${g.y - 12} ${g.width + 24} ${g.height + 24}`);
    const a = prefix.getBBox(), b = rotation.getBBox();
    const y = Math.min(a.y, b.y) - 16;
    const height = Math.max(a.y + a.height, b.y + b.height) - y + 16;
    for (const [canvas, width] of [[prefix, a.width], [rotation, b.width]]) {
        canvas.setAttribute('viewBox', `-16 ${y} ${width + 32} ${height}`);
        canvas.style.setProperty('--ink-width', width + 32);
    }
    title.classList.add('pen-ready');
    // Work in viewport pixels until the last frame, then restore the original SVG
    // transforms. Each letter rotates as one rigid unit around its baseline.
    function welcome(draw, portrait) {
        const box = portrait.getBoundingClientRect();
        const area = sheet.getBoundingClientRect();
        const unit = area.width / sheet.viewBox.baseVal.width;
        const top = hero.getBoundingClientRect().top;
        const room = innerHeight - top;
        const size = Math.min(innerWidth * .56, room * .46, 475);
        const cx = innerWidth / 2;
        const cy = top + room * .56;
        const radius = Math.min(size * .82, innerWidth * .37);
        const arcY = cy - size * .98 + radius;
        const span = 2.42;
        const bounds = greeting.group.getBBox();
        const middle = bounds.x + bounds.width / 2;
        const resting = greeting.group.transform.baseVal.consolidate().matrix;
        const letters = greeting.letters.map(glyph => {
            const b = glyph.getBBox();
            const x = b.x + b.width / 2;
            return {glyph, x, angle: (x - middle) / bounds.width * span};
        });
        const writing = greeting.strokes;
        const total = writing.reduce((sum, s) => sum + s.gap + s.duration, 0);
        const original = greeting.group.getAttribute('transform');
        greeting.group.removeAttribute('transform');
        const mix = (a, b, t) => a + (b - a) * t;
        function position(t) {
            const dx = (cx - box.left - box.width / 2) * (1 - t);
            const dy = (cy - box.top - box.height / 2) * (1 - t);
            portrait.style.transform = `translate(${dx}px,${dy}px) scale(${mix(size / box.width, 1, t)})`;
            const zoom = mix(radius * span / bounds.width / unit, resting.a, t);
            const centerX = mix((cx - area.left) / unit + sheet.viewBox.baseVal.x, resting.a * middle + resting.e, t);
            const baseline = mix((arcY - radius - area.top) / unit + sheet.viewBox.baseVal.y, resting.d * 200 + resting.f, t);
            for (const {glyph, x, angle} of letters) {
                const a = angle * (1 - t);
                const distance = (x - middle) * zoom;
                const px = centerX + distance * (a ? Math.sin(a) / a : 1);
                const py = baseline + distance * (a ? (1 - Math.cos(a)) / a : 0);
                glyph.setAttribute('transform', `translate(${px} ${py}) rotate(${a * 180 / Math.PI}) scale(${zoom}) translate(${-x} -200)`);
            }
        }
        position(0);
        root.classList.replace('welcome-pending', 'welcome-active');
        draw?.(2.55);
        return new Promise(resolve => {
            let frameId, start, current = 0, spent = 0;
            const events = new AbortController();
            const options = {signal: events.signal, once: true};
            function finish(skipped) {
                events.abort();
                cancelAnimationFrame(frameId);
                portrait.style.transform = '';
                greeting.group.setAttribute('transform', original);
                letters.forEach(({glyph}) => glyph.removeAttribute('transform'));
                root.classList.remove('welcome-active');
                if (skipped) {
                    portrait.querySelectorAll('mask path').forEach(path =>
                        path.getAnimations().forEach(animation => animation.finish()));
                }
                resolve(skipped);
            }
            function tick(now) {
                start ??= now;
                const time = now - start;
                const inkTime = total * Math.min(1, time / 1720);
                while (current < writing.length) {
                    const s = writing[current];
                    const fraction = (inkTime - spent - s.gap) / s.duration;
                    if (fraction < 0) break;
                    paint(s, Math.min(1, fraction));
                    if (fraction < 1) break;
                    spent += s.duration + s.gap;
                    current++;
                }
                if (time >= 3000) return finish(false);
                if (time > 1840) {
                    const t = (time - 1840) / 1160;
                    position(t * t * (3 - 2 * t));
                }
                frameId = requestAnimationFrame(tick);
            }
            const skip = () => finish(true);
            for (const name of ['scroll', 'resize', 'pagehide', 'hashchange']) {
                window.addEventListener(name, skip, options);
            }
            document.addEventListener('visibilitychange', skip, options);
            hero.querySelector('.intro-link').addEventListener('focus', skip, options);
            reduce.addEventListener('change', skip, options);
            frameId = requestAnimationFrame(tick);
        });
    }

    const portrait = hero.querySelector('.intro-portrait');
    let completedOpening = false;
    if (root.classList.contains('welcome-pending')) {
        const [draw] = await Promise.all([
            typeof portraitReady === 'undefined' ? null : portraitReady,
            portrait.querySelector('img').decode().catch(() => {}),
            document.fonts.ready
        ]);
        if (root.classList.contains('welcome-pending') && !reduce.matches &&
            !scrollY && !document.hidden && !location.hash) {
            completedOpening = !(await welcome(draw, portrait));
        }
    }
    greeting.strokes.forEach(s => paint(s, 1));
    if (completedOpening && !reduce.matches) {
        hero.querySelector('.intro-link').animate?.([
            {opacity: 0, translate: '0 6px'}, {opacity: 1, translate: '0 0'}
        ], {duration: 340, easing: 'ease-out'});
    } else {
        permanent.forEach(s => paint(s, 1));
        active = phrases[0];
        active.forEach(s => paint(s, 1));
        cursor = active.length;
        holdRemaining = 2500;
    }
    toggle.addEventListener('click', toggleWriting);
    title.addEventListener('click', () => {
        if (!window.getSelection().toString()) toggleWriting();
    });
    reduce.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
})().catch(error => console.warn('Using text headline', error))
    .finally(() => document.documentElement.classList.remove('pen-loading', 'welcome-pending', 'welcome-active'));
