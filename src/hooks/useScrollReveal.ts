import { useEffect } from 'react';

/**
 * Drives the scroll reveals and pointer depth defined in index.css.
 *
 * Why this is a hook rather than per-element motion components: a component per
 * animated element means a React state update per element, and on a long page
 * that is dozens of renders on scroll. Here one IntersectionObserver watches
 * everything and only toggles a class — React never re-renders, and each element
 * is unobserved the moment it plays.
 *
 * Cost of the whole system:
 *   - one IntersectionObserver, disconnected when it has nothing left to watch
 *   - pointer handlers on [data-tilt] and [data-parallax] only, passive, and
 *     coalesced through requestAnimationFrame so pointermove cannot outrun paint
 *
 * It is skipped entirely when the visitor prefers reduced motion, in which case
 * the CSS already renders everything in its final state and no JS runs at all.
 */
export function useScrollReveal() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) return; // CSS renders the final state; do nothing.

    /*
     * threshold: 0, not 0.12.
     *
     * A [data-reveal="wipe"] heading starts at clip-path: inset(0 100% 0 0),
     * i.e. clipped to zero visible area. The IntersectionObserver computes a
     * target's intersectionRect from its clipped box, so its intersectionRatio
     * is 0 until the clip opens — and a threshold of anything above 0 is never
     * crossed. Those headings (every section title on the homepage) stayed
     * invisible forever. threshold 0 still fires on the clipped box's geometry,
     * which is what we want: the reveal is triggered by where the element is
     * on the page, not by how much of it the clip currently shows.
     */
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-revealed');
          // Play once. Re-animating on every scroll past is distracting and
          // keeps the observer alive for the life of the page.
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0 }
    );

    /*
     * Stagger siblings that share a reveal group so a row of cards arrives in
     * sequence rather than as one block. Capped so a long list never ends up
     * waiting seconds for its last item.
     */
    const grouped = new WeakSet<Element>();
    const registered = new WeakSet<Element>();

    /**
     * Register every [data-reveal] element that has appeared since the last
     * scan.
     *
     * This has to be a live scan rather than one pass on mount. Sections mount
     * after the session check resolves and after view switches, and an element
     * that was never observed keeps its pre-reveal CSS — for [data-reveal="wipe"]
     * that is clip-path: inset(0 100% 0 0), i.e. a heading that is permanently
     * invisible. Scanning again whenever the DOM changes is what makes those
     * late headings arrive instead of vanishing.
     */
    const register = () => {
      const fresh = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'))
        .filter(el => !registered.has(el));
      if (fresh.length === 0) return;

      const groups = new Map<Element, number>();
      fresh.forEach(el => {
        registered.add(el);
        const parent = el.parentElement;
        if (parent && !grouped.has(parent)) {
          const index = groups.get(parent) ?? 0;
          if (index > 0) el.style.transitionDelay = `${Math.min(index * 70, 350)}ms`;
          groups.set(parent, index + 1);
        }
        // Already on screen when it mounts (a section injected above the
        // fold): reveal immediately rather than waiting for a scroll that may
        // never come.
        const rect = el.getBoundingClientRect();
        const inView = rect.top < window.innerHeight && rect.bottom > 0;
        if (inView) el.classList.add('is-revealed');
        else observer.observe(el);
      });
    };

    register();

    /*
     * React mounts sections asynchronously (session check, view switches,
     * platform tabs), so watch for added nodes and register them. Observing
     * childList on the body covers every container without wiring per-section
     * callbacks.
     */
    const mutations = new MutationObserver(() => register());
    mutations.observe(document.body, { childList: true, subtree: true });

    /* ---- pointer depth -------------------------------------------------------
     * Tilt cards toward the pointer and drift parallax art. Both are written as
     * CSS custom properties so the browser interpolates on the compositor. */
    const cleanups: Array<() => void> = [];
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');

    if (fine.matches) {
      const tilts = Array.from(document.querySelectorAll<HTMLElement>('[data-tilt]'));
      tilts.forEach(el => {
        let frame = 0;
        const max = Number(el.dataset.tilt) || 5;

        const onMove = (event: PointerEvent) => {
          if (frame) return; // coalesce to one write per frame
          frame = requestAnimationFrame(() => {
            frame = 0;
            const rect = el.getBoundingClientRect();
            const px = (event.clientX - rect.left) / rect.width - 0.5;
            const py = (event.clientY - rect.top) / rect.height - 0.5;
            // Invert Y so the card leans toward the pointer rather than away.
            el.style.setProperty('--tilt-x', `${(-py * max).toFixed(2)}deg`);
            el.style.setProperty('--tilt-y', `${(px * max).toFixed(2)}deg`);
          });
        };

        const onLeave = () => {
          if (frame) { cancelAnimationFrame(frame); frame = 0; }
          el.style.setProperty('--tilt-x', '0deg');
          el.style.setProperty('--tilt-y', '0deg');
        };

        el.addEventListener('pointermove', onMove, { passive: true });
        el.addEventListener('pointerleave', onLeave, { passive: true });
        cleanups.push(() => {
          if (frame) cancelAnimationFrame(frame);
          el.removeEventListener('pointermove', onMove);
          el.removeEventListener('pointerleave', onLeave);
        });
      });

      /*
       * Parallax: one scroll handler for all layers, reading a cached offset per
       * element rather than measuring layout on every frame. Only elements
       * currently on screen are touched.
       */
      const layers = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax]'));
      if (layers.length > 0) {
        const visible = new Set<HTMLElement>();
        const visibility = new IntersectionObserver(
          entries => {
            entries.forEach(entry => {
              if (entry.isIntersecting) visible.add(entry.target as HTMLElement);
              else visible.delete(entry.target as HTMLElement);
            });
          },
          { rootMargin: '20% 0px 20% 0px' }
        );
        layers.forEach(el => visibility.observe(el));

        let frame = 0;
        const onScroll = () => {
          if (frame || visible.size === 0) return;
          frame = requestAnimationFrame(() => {
            frame = 0;
            const mid = window.innerHeight / 2;
            visible.forEach(el => {
              const rect = el.getBoundingClientRect();
              const strength = Number(el.dataset.parallax) || 0.12;
              // Distance of the element's centre from the viewport centre.
              const offset = (rect.top + rect.height / 2 - mid) * -strength;
              el.style.setProperty('--parallax', `${offset.toFixed(1)}px`);
            });
          });
        };

        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
        cleanups.push(() => {
          if (frame) cancelAnimationFrame(frame);
          window.removeEventListener('scroll', onScroll);
          visibility.disconnect();
        });
      }
    }

    return () => {
      mutations.disconnect();
      observer.disconnect();
      cleanups.forEach(fn => fn());
    };
  }, []);
}
