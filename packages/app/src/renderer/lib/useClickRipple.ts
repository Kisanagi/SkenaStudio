import { useEffect } from 'react';

const INTERACTIVE_SELECTOR = [
  'button:not(:disabled)',
  '.tab',
  '.bottom-tab',
  '.tree-row',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="tab"]',
].join(', ');

/**
 * Renders a lightweight, clipped radial ripple overlay on pointerdown for interactive
 * controls so every click feels smooth and responsive without triggering React re-renders
 * or altering element overflow.
 */
export function useClickRippleEffect() {
  useEffect(() => {
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const rawTarget = event.target;
      if (!(rawTarget instanceof Element)) return;

      const interactive = rawTarget.closest(INTERACTIVE_SELECTOR);
      if (!(interactive instanceof HTMLElement)) return;
      if (
        interactive.matches(':disabled') ||
        interactive.dataset.noRipple === 'true' ||
        Boolean(interactive.closest('.monaco-editor'))
      ) {
        return;
      }

      const rect = interactive.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const computed = window.getComputedStyle(interactive);
      const container = document.createElement('span');
      container.className = 'skena-ripple-host';
      container.style.left = `${rect.left}px`;
      container.style.top = `${rect.top}px`;
      container.style.width = `${rect.width}px`;
      container.style.height = `${rect.height}px`;
      container.style.borderRadius = computed.borderRadius || '4px';

      const diameter = Math.max(rect.width, rect.height) * 2.1;
      const wave = document.createElement('span');
      wave.className = 'skena-ripple-wave';
      wave.style.width = `${diameter}px`;
      wave.style.height = `${diameter}px`;
      wave.style.left = `${event.clientX - rect.left - diameter / 2}px`;
      wave.style.top = `${event.clientY - rect.top - diameter / 2}px`;

      container.appendChild(wave);
      document.body.appendChild(container);

      let removed = false;
      const cleanup = () => {
        if (removed) return;
        removed = true;
        container.remove();
      };

      wave.addEventListener('animationend', cleanup, { once: true });
      window.setTimeout(cleanup, 520);
    };

    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);
}
