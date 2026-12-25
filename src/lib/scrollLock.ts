// Shared page scroll lock for full-screen overlays (recap player, final battle, slots).
// Ref-counted: nested or overlapping overlays can open and close in any order and the page
// always scrolls again once the last one closes. (Each overlay saving and restoring
// body.style.overflow itself could restore a stale "hidden" and leave the page stuck.)
let count = 0;

export function lockScroll(): () => void {
  count += 1;
  document.body.style.overflow = 'hidden';
  let released = false;
  return () => {
    if (released) return;
    released = true;
    count = Math.max(0, count - 1);
    if (count === 0) document.body.style.removeProperty('overflow');
  };
}
