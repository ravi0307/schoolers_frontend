// Shared by every drawer so stacked overlays restore the page only after the
// last drawer releases its lock, regardless of cleanup order.
let activeLocks = 0;
let previousOverflow = "";

export function lockBodyScroll() {
  if (activeLocks === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  activeLocks += 1;
}

export function releaseBodyScroll() {
  activeLocks = Math.max(0, activeLocks - 1);
  if (activeLocks === 0) {
    document.body.style.overflow = previousOverflow;
  }
}
