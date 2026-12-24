// A tap you can feel. An iPhone gives one when a native switch is flipped, so a hidden switch is.
// Other phones have a proper call for it.

let on = true, box = null;

export const setHaptics = (value) => { on = value; };

export function tap(ms = 8) {
  if (!on) return;
  if (navigator.vibrate) { navigator.vibrate(ms); return; }
  if (!box) {
    box = document.createElement('label');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    box.append(input);
    document.body.append(box);
  }
  box.click();
}

export function double() {
  tap(12);
  setTimeout(() => tap(12), 90);
}
