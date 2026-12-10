import { autoAnimate } from './auto-animate.min.mjs';

window.autoAnimate = autoAnimate;
window.applyAutoAnimate = function (elOrSelector, opts = {}) {
  const el = typeof elOrSelector === 'string' ? document.querySelector(elOrSelector) : elOrSelector;
  if (!el || el.__aaBound) return null;
  el.__aaBound = true;
  return autoAnimate(el, { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', ...opts });
};
