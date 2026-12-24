// People can make a phone's text larger. Android's apps then draw every letter larger than the CSS says, while boxes and icons keep
// their size. No media query tells, so this measures it.

/** How much larger than asked for text is drawn in `root`: 1 is as usual. */
export function textScale(root: ShadowRoot) {
  const ruler = document.createElement('i');
  ruler.className = 'ruler';
  ruler.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;line-height:1';
  ruler.textContent = '0';
  root.append(ruler);
  const scale = ruler.offsetHeight / 100;
  ruler.remove();
  return scale || 1;
}
