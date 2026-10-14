// Update server-driven UI without replacing buttons, focused fields or hydrated avatars.
// Markup comes from the same escaped templates as before; this changes node lifetime only.
const KEYS = ['id', 'data-h15-room', 'data-h15-notice', 'data-h15', 'data-h15-ui', 'data-r15-person', 'data-r15-give', 'data-r15-pop', 'data-r15-react', 'data-r15', 'data-pic'];
function key(node) {
  if (node.nodeType !== 1) return '';
  for (const name of KEYS) if (node.hasAttribute(name)) return node.tagName + ':' + name + ':' + node.getAttribute(name);
  return '';
}
const compatible = (a, b) => a && a.nodeType === b.nodeType && (a.nodeType !== 1 || a.tagName === b.tagName);
function patchNode(current, fresh) {
  if (current.nodeType !== 1) {
    if (current.nodeValue !== fresh.nodeValue) current.nodeValue = fresh.nodeValue;
    return;
  }
  const samePicture = fresh.hasAttribute('data-pic') && current.getAttribute('data-pic') === fresh.getAttribute('data-pic');
  for (const attribute of [...current.attributes]) if (!fresh.hasAttribute(attribute.name)) current.removeAttribute(attribute.name);
  for (const attribute of fresh.attributes) if (current.getAttribute(attribute.name) !== attribute.value) current.setAttribute(attribute.name, attribute.value);
  // hydratePics owns the image inside this placeholder, including animated GIF playback.
  if (!samePicture) patchChildren(current, fresh);
}
function patchChildren(parent, fresh) {
  const old = [...parent.childNodes], keyed = new Map();
  for (const node of old) { const k = key(node); if (k && !keyed.has(k)) keyed.set(k, node); }
  const used = new Set();
  let cursor = parent.firstChild;
  for (const next of [...fresh.childNodes]) {
    const k = key(next);
    let node = k ? keyed.get(k) : cursor;
    if (!compatible(node, next) || used.has(node) || (!k && key(node))) node = null;
    if (!node) { node = next; parent.insertBefore(node, cursor); }
    else {
      if (node !== cursor) parent.insertBefore(node, cursor);
      patchNode(node, next);
    }
    used.add(node); cursor = node.nextSibling;
  }
  for (const node of old) if (!used.has(node)) node.remove();
}
export function patchMarkup(parent, markup) {
  const template = parent.ownerDocument.createElement('template'); template.innerHTML = markup;
  const scope = parent.getRootNode(), focused = scope.activeElement;
  const retainFocus = focused && parent.contains(focused);
  const scroll = [parent, ...parent.querySelectorAll('*')].filter(el => el.scrollTop || el.scrollLeft).map(el => [el, el.scrollTop, el.scrollLeft]);
  patchChildren(parent, template.content);
  if (retainFocus && focused.isConnected && scope.activeElement !== focused) focused.focus({preventScroll: true});
  for (const [el, top, left] of scroll) if (el.isConnected) { el.scrollTop = top; el.scrollLeft = left; }
}
