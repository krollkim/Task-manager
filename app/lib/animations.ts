import gsap from 'gsap';

/**
 * Entrance/exit presets. With the OS "reduce motion" setting on, nothing slides or scales:
 * the element only fades (short), so it still appears and callbacks (onComplete) still fire.
 */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const FADE_IN = { opacity: 1, duration: 0.12, ease: 'none' };

const enter = (targets: Element | Element[], from: gsap.TweenVars, to: gsap.TweenVars) =>
  prefersReducedMotion()
    ? gsap.fromTo(targets, { opacity: 0 }, FADE_IN)
    : gsap.fromTo(targets, from, to);

export const cardEnter = (el: Element, delay = 0) =>
  enter(el, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.22, delay, ease: 'power2.out' });

/** -1 in a right-to-left page (Hebrew): a slide "from the start edge" comes from the right there */
const startSide = () => (typeof document !== 'undefined' && document.documentElement.dir === 'rtl' ? -1 : 1);

/** A list row slides in from the start edge (left in English, right in Hebrew) */
export const listItemEnter = (el: Element, delay = 0) =>
  enter(el, { opacity: 0, x: -8 * startSide() }, { opacity: 1, x: 0, duration: 0.22, delay, ease: 'power2.out' });

export const viewTransition = (el: Element) =>
  enter(el, { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' });

export const modalEnter = (el: Element) =>
  enter(el, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.22, ease: 'power2.out' });

export const modalExit = (el: Element, onComplete: () => void) =>
  prefersReducedMotion()
    ? gsap.to(el, { opacity: 0, duration: 0.12, ease: 'none', onComplete })
    : gsap.to(el, { opacity: 0, scale: 0.96, duration: 0.18, ease: 'power2.in', onComplete });

export const staggerEnter = (els: Element[]) =>
  enter(els, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.22, stagger: 0.05, ease: 'power2.out' });
