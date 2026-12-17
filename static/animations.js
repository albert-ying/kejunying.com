// Site behaviour for kejunying.com: a back-to-top button.
// No decorative motion. Smooth scrolling follows prefers-reduced-motion.

(function() {
    'use strict';

    const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reducedMotion = () => reduceMotionQuery.matches;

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
        initBackToTop();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
