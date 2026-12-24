// What you feel in your hand. Most phones have a call for it. An iPhone only gives a tick when a native
// switch is flipped: up to iOS 26.4 a page could flip a hidden one, since then only a finger can.
// So on an iPhone the controls that matter carry a switch of their own (see Feel in kit.js), and
// what happens without a finger on it is felt where that is still possible, and heard elsewhere.

let on = true, box = null;

export const setHaptics = (value) => { on = value; };

const iPhone = 'switch' in HTMLInputElement.prototype && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
export const feels = () => on && iPhone;

// A finger on a control.
export function tap(ms = 8) { if (on && !iPhone) navigator.vibrate?.(ms); }

// Something that happens by itself: the top of the swing, a ball coming down.
export function bump(ms = 8) {
  if (!on) return;
  if (!iPhone) { navigator.vibrate?.(ms); return; }
  if (!box) {
    box = document.createElement('label');
    box.style.display = 'none';
    box.innerHTML = '<input type="checkbox" switch>';
    document.body.append(box);
  }
  box.click();
}

export function double() {
  bump(12);
  setTimeout(bump, 90, 12);
}
