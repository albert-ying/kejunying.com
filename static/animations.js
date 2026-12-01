// Site behaviour for kejunying.com: the featured-work carousel and a back-to-top button.
// No decorative motion. Smooth scrolling and slide transitions follow prefers-reduced-motion.

(function() {
    'use strict';

    const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reducedMotion = () => reduceMotionQuery.matches;

    // ==================== PUBLICATIONS CAROUSEL ====================
    // Manual only: buttons, dots, arrow keys and swipe. It never advances on its own.
    function initPublicationsCarousel() {
        const carousel = document.querySelector('.pub-carousel');
        if (!carousel) return;

        const track = carousel.querySelector('.pub-carousel-track');
        const cards = Array.from(carousel.querySelectorAll('.pub-card'));
        const dotsContainer = carousel.querySelector('.pub-dots');
        const prevBtn = carousel.querySelector('.pub-nav-prev');
        const nextBtn = carousel.querySelector('.pub-nav-next');
        if (!track || cards.length === 0) return;

        let currentIndex = 0;
        let dotCount = -1;

        // How many cards fit side by side, measured from the layout (card width plus the track gap).
        function visibleCards() {
            const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
            const step = cards[0].getBoundingClientRect().width + gap;
            if (step <= 0) return 1;
            return Math.max(1, Math.round((track.clientWidth + gap) / step));
        }

        function maxIndex() {
            return Math.max(0, cards.length - visibleCards());
        }

        function buildDots(count) {
            if (!dotsContainer || count === dotCount) return;
            dotCount = count;
            dotsContainer.innerHTML = '';
            for (let i = 0; i < count; i++) {
                const dot = document.createElement('button');
                dot.type = 'button';
                dot.className = 'pub-dot';
                dot.setAttribute('aria-label', 'Show publication ' + (i + 1));
                dot.addEventListener('click', () => goToSlide(i));
                dotsContainer.appendChild(dot);
            }
        }

        function update() {
            const last = maxIndex();
            currentIndex = Math.min(currentIndex, last);
            buildDots(last + 1);

            // offsetLeft already includes the gaps between cards, so the target card lands flush left.
            const offset = cards[currentIndex].offsetLeft - cards[0].offsetLeft;
            track.style.transition = reducedMotion() ? 'none' : '';
            track.style.transform = offset ? `translateX(${-offset}px)` : '';

            const visible = visibleCards();
            cards.forEach((card, i) => {
                const shown = i >= currentIndex && i < currentIndex + visible;
                card.setAttribute('aria-hidden', shown ? 'false' : 'true');
                card.querySelectorAll('a').forEach(a => { a.tabIndex = shown ? 0 : -1; });
            });

            if (dotsContainer) {
                dotsContainer.querySelectorAll('.pub-dot').forEach((dot, i) => {
                    const active = i === currentIndex;
                    dot.classList.toggle('active', active);
                    if (active) dot.setAttribute('aria-current', 'true');
                    else dot.removeAttribute('aria-current');
                });
            }
            if (prevBtn) prevBtn.disabled = currentIndex === 0;
            if (nextBtn) nextBtn.disabled = currentIndex >= last;
        }

        function goToSlide(index) {
            currentIndex = Math.max(0, Math.min(index, maxIndex()));
            update();
        }

        if (prevBtn) prevBtn.addEventListener('click', () => goToSlide(currentIndex - 1));
        if (nextBtn) nextBtn.addEventListener('click', () => goToSlide(currentIndex + 1));

        carousel.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') { e.preventDefault(); goToSlide(currentIndex - 1); }
            if (e.key === 'ArrowRight') { e.preventDefault(); goToSlide(currentIndex + 1); }
        });

        let touchStartX = 0;
        let touchStartY = 0;
        track.addEventListener('touchstart', (e) => {
            touchStartX = e.changedTouches[0].clientX;
            touchStartY = e.changedTouches[0].clientY;
        }, { passive: true });
        track.addEventListener('touchend', (e) => {
            const dx = touchStartX - e.changedTouches[0].clientX;
            const dy = touchStartY - e.changedTouches[0].clientY;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
                goToSlide(currentIndex + (dx > 0 ? 1 : -1));
            }
        }, { passive: true });

        let resizeTimer;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(update, 100);
        });

        update();
    }

    // ==================== BACK TO TOP ====================
    function initBackToTop() {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'back-to-top';
        btn.setAttribute('aria-label', 'Back to top');
        btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"></polyline></svg>';
        document.body.appendChild(btn);

        let ticking = false;
        function updateVisibility() {
            btn.classList.toggle('visible', window.scrollY > 600);
            ticking = false;
        }

        btn.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
        });

        window.addEventListener('scroll', () => {
            if (!ticking) {
                ticking = true;
                requestAnimationFrame(updateVisibility);
            }
        }, { passive: true });
        updateVisibility();
    }

    function init() {
        initPublicationsCarousel();
        initBackToTop();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
