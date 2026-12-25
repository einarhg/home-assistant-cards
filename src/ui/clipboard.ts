// Copies a text for somebody. Browsers have a clipboard for pages only over https, and many homes open Home Assistant over plain http.
// There the page selects the text and asks for a copy, as a person would.

/** Says whether the text was copied. */
export async function copyText(text: string) {
  // Not there over http, whatever TypeScript says.
  const clipboard = navigator.clipboard as Clipboard | undefined;
  if (clipboard) {
    try {
      await clipboard.writeText(text);
      return true;
    } catch { /* It may be refused. */ }
  }
  return copySelected(text);
}

/** What has the focus, wherever it is inside other elements. */
function focused() {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

function copySelected(text: string) {
  const before = focused();
  const box = document.createElement('textarea');
  box.value = text;
  box.style.cssText = 'position:fixed;top:0;opacity:0';
  document.body.append(box);
  box.select();
  try {
    return document.execCommand('copy');
  } finally {
    box.remove();
    if (before instanceof HTMLElement) before.focus({ preventScroll: true });
  }
}
