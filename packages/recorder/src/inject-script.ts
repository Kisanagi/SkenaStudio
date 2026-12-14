/**
 * Browser-side script injected into every frame via Playwright context.addInitScript.
 * Captures user interactions in 'record' mode and highlights/inspects elements in 'spy' mode.
 */
export const RECORDER_INJECT_SCRIPT = `
(() => {
  if (window.__skenaInjected) return;
  window.__skenaInjected = true;
  window.__skenaMode = window.__skenaMode || 'record';
  const sessionToken = window.__skenaToken || '';
  const nativeEmit = typeof window.__skenaEmit === 'function' ? window.__skenaEmit : null;
  try {
    delete window.__skenaToken;
    delete window.__skenaEmit;
  } catch {
    // Binding property may be non-configurable in some engines; token verification still protects it.
  }

  function getFrameSelector() {
    try {
      if (window === window.top) return null;
      const frameEl = window.frameElement;
      if (!frameEl) return null;
      if (frameEl.id) return '#' + frameEl.id;
      const name = frameEl.getAttribute('name');
      if (name) return 'iframe[name="' + name + '"]';
      const src = frameEl.getAttribute('src');
      if (src) return 'iframe[src="' + src + '"]';
      return 'iframe';
    } catch {
      return null;
    }
  }

  function getCssPath(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + CSS.escape(el.id);
    const parts = [];
    let current = el;
    while (current && current.nodeType === 1 && parts.length < 5) {
      let selector = current.tagName.toLowerCase();
      if (current.id) {
        parts.unshift('#' + CSS.escape(current.id));
        break;
      }
      const parent = current.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(c => c.tagName === current.tagName);
        if (siblings.length > 1) {
          selector += ':nth-of-type(' + (siblings.indexOf(current) + 1) + ')';
        }
      }
      parts.unshift(selector);
      current = parent;
    }
    return parts.join(' > ');
  }

  function getXPath(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '//*[@id="' + el.id + '"]';
    const parts = [];
    let current = el;
    while (current && current.nodeType === 1) {
      let index = 1;
      let sibling = current.previousElementSibling;
      while (sibling) {
        if (sibling.tagName === current.tagName) index++;
        sibling = sibling.previousElementSibling;
      }
      parts.unshift(current.tagName.toLowerCase() + '[' + index + ']');
      current = current.parentElement;
    }
    return '/' + parts.join('/');
  }

  function getLabelText(el) {
    if (el.id) {
      const lbl = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      if (lbl && lbl.innerText) return lbl.innerText.trim();
    }
    const parentLabel = el.closest('label');
    if (parentLabel) {
      const clone = parentLabel.cloneNode(true);
      clone.querySelectorAll('input,select,textarea,button').forEach(n => n.remove());
      const txt = (clone.textContent || '').trim();
      if (txt) return txt;
    }
    return undefined;
  }

  function snapshotElement(el) {
    const tag = el.tagName ? el.tagName.toLowerCase() : 'div';
    const rawText = (el.innerText || el.textContent || '').trim();
    return {
      tag,
      id: el.id || undefined,
      testId: el.getAttribute('data-testid') || el.getAttribute('data-test-id') || undefined,
      name: el.getAttribute('name') || undefined,
      role: el.getAttribute('role') || undefined,
      ariaLabel: el.getAttribute('aria-label') || undefined,
      placeholder: el.getAttribute('placeholder') || undefined,
      labelText: getLabelText(el),
      text: rawText && rawText.length <= 80 ? rawText : undefined,
      cssPath: getCssPath(el),
      xpath: getXPath(el),
      frameSelector: getFrameSelector(),
      inputType: tag === 'input' ? (el.getAttribute('type') || 'text') : undefined,
    };
  }

  function emit(payload) {
    if (nativeEmit) {
      nativeEmit(Object.assign({ token: sessionToken }, payload));
    }
  }

  // Spy highlight overlay
  let overlay = null;
  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = '__skena_spy_overlay';
    overlay.style.cssText =
      'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #3b82f6;background:rgba(59,130,246,0.15);border-radius:3px;display:none;';
    document.documentElement.appendChild(overlay);
    return overlay;
  }

  document.addEventListener('mousemove', (e) => {
    if (window.__skenaMode !== 'spy') {
      if (overlay) overlay.style.display = 'none';
      return;
    }
    const target = e.target;
    if (!(target instanceof Element) || target.id === '__skena_spy_overlay') return;
    const rect = target.getBoundingClientRect();
    const box = ensureOverlay();
    box.style.display = 'block';
    box.style.left = rect.left + 'px';
    box.style.top = rect.top + 'px';
    box.style.width = rect.width + 'px';
    box.style.height = rect.height + 'px';
  }, true);

  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    if (window.__skenaMode === 'spy') {
      e.preventDefault();
      e.stopPropagation();
      emit({ kind: 'spy', snapshot: snapshotElement(target) });
      return;
    }

    if (window.__skenaMode !== 'record') return;

    const tag = target.tagName.toLowerCase();
    const inputType = tag === 'input' ? (target.getAttribute('type') || 'text').toLowerCase() : '';
    // Avoid duplicate click before setText/selectOption/check on form inputs
    if (tag === 'select' || (tag === 'input' && !['button', 'submit', 'reset'].includes(inputType)) || tag === 'textarea') {
      return;
    }

    emit({
      kind: 'action',
      keyword: 'click',
      snapshot: snapshotElement(target),
      extraArgs: {},
    });
  }, true);

  document.addEventListener('change', (e) => {
    if (window.__skenaMode !== 'record') return;
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const tag = target.tagName.toLowerCase();

    if (tag === 'select') {
      const sel = target;
      emit({
        kind: 'action',
        keyword: 'selectOption',
        snapshot: snapshotElement(target),
        extraArgs: { value: sel.value },
      });
      return;
    }

    if (tag === 'input') {
      const inp = target;
      const type = (inp.type || 'text').toLowerCase();
      if (type === 'checkbox') {
        emit({
          kind: 'action',
          keyword: inp.checked ? 'check' : 'uncheck',
          snapshot: snapshotElement(target),
          extraArgs: {},
        });
        return;
      }
      if (type === 'radio') {
        emit({
          kind: 'action',
          keyword: 'check',
          snapshot: snapshotElement(target),
          extraArgs: {},
        });
        return;
      }
      if (!['button', 'submit', 'reset', 'file'].includes(type)) {
        emit({
          kind: 'action',
          keyword: 'setText',
          snapshot: snapshotElement(target),
          extraArgs: { text: inp.value },
        });
      }
      return;
    }

    if (tag === 'textarea') {
      emit({
        kind: 'action',
        keyword: 'setText',
        snapshot: snapshotElement(target),
        extraArgs: { text: target.value },
      });
    }
  }, true);
})();
`;
