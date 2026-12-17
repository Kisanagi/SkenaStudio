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

  function escapeAttrVal(val) {
    return String(val).replace(/\\\\/g, '\\\\\\\\').replace(/"/g, '\\\\"');
  }

  function safeQueryCount(selector) {
    try {
      return document.querySelectorAll(selector).length;
    } catch {
      return 0;
    }
  }

  function isUniqueId(id) {
    return Boolean(id) && safeQueryCount('[id="' + escapeAttrVal(id) + '"]') === 1;
  }

  function getCustomTestAttr(el) {
    const attrs = ['data-qa', 'data-cy', 'data-test', 'data-test-id', 'data-automation-id'];
    for (const attr of attrs) {
      const val = el.getAttribute(attr);
      if (val && val.trim()) {
        return { name: attr, value: val.trim() };
      }
    }
    return undefined;
  }

  function getCssPath(el) {
    if (!el || el.nodeType !== 1) return '';
    if (isUniqueId(el.id)) return '#' + CSS.escape(el.id);
    const parts = [];
    let current = el;
    while (current && current.nodeType === 1 && parts.length < 15) {
      let selector = current.tagName.toLowerCase();
      if (isUniqueId(current.id)) {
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
      if (parts.length >= 5 && safeQueryCount(parts.join(' > ')) === 1) {
        break;
      }
      current = parent;
    }
    return parts.join(' > ');
  }

  function getXPath(el) {
    if (!el || el.nodeType !== 1) return '';
    if (isUniqueId(el.id)) return '//*[@id="' + el.id + '"]';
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

  function inferDomRole(el) {
    const explicit = el.getAttribute('role');
    if (explicit) return explicit.toLowerCase();
    const tag = el.tagName ? el.tagName.toLowerCase() : '';
    if (tag === 'button') return 'button';
    if (tag === 'a') return 'link';
    if (tag === 'select') return 'combobox';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'input') {
      const t = (el.getAttribute('type') || 'text').toLowerCase();
      if (t === 'checkbox') return 'checkbox';
      if (t === 'radio') return 'radio';
      if (t === 'submit' || t === 'button') return 'button';
      return 'textbox';
    }
    return undefined;
  }

  function getAccessibleName(el) {
    const aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim();
    const lbl = getLabelText(el);
    if (lbl) return lbl;
    return (el.innerText || el.textContent || '').trim();
  }

  function computeMatchCounts(el, snap) {
    const counts = {};
    if (snap.testId) {
      counts.testId = safeQueryCount('[data-testid="' + escapeAttrVal(snap.testId) + '"]');
    }
    if (snap.customTestAttr) {
      counts.customTestAttr = safeQueryCount(
        '[' + snap.customTestAttr.name + '="' + escapeAttrVal(snap.customTestAttr.value) + '"]',
      );
    }
    if (snap.id) {
      counts.id = safeQueryCount('[id="' + escapeAttrVal(snap.id) + '"]');
    }
    if (snap.name) {
      counts.name = safeQueryCount(snap.tag + '[name="' + escapeAttrVal(snap.name) + '"]');
    }
    if (snap.cssPath) {
      counts.cssPath = safeQueryCount(snap.cssPath);
    }
    if (snap.placeholder) {
      const needle = snap.placeholder.trim().toLowerCase();
      counts.placeholder = Array.from(document.querySelectorAll('[placeholder]')).filter((n) =>
        (n.getAttribute('placeholder') || '').toLowerCase().includes(needle),
      ).length;
    }
    if (snap.labelText) {
      const needle = snap.labelText.trim().toLowerCase();
      const matched = new Set();
      document.querySelectorAll('label').forEach((lbl) => {
        if ((lbl.textContent || '').toLowerCase().includes(needle)) {
          const forId = lbl.getAttribute('for');
          const ctrl = forId
            ? document.getElementById(forId)
            : lbl.querySelector('input,select,textarea');
          if (ctrl) matched.add(ctrl);
        }
      });
      document.querySelectorAll('[aria-label]').forEach((n) => {
        if ((n.getAttribute('aria-label') || '').toLowerCase().includes(needle)) {
          matched.add(n);
        }
      });
      counts.label = matched.size;
    }
    const role = inferDomRole(el);
    const accName = (snap.ariaLabel || snap.labelText || snap.text || '').trim();
    if (role && accName && accName.length <= 60) {
      const needle = accName.toLowerCase();
      const roleSelector =
        role === 'button'
          ? 'button,input[type="submit"],input[type="button"],[role="button"]'
          : role === 'link'
            ? 'a,[role="link"]'
            : role === 'textbox'
              ? 'input,textarea,[role="textbox"]'
              : role === 'combobox'
                ? 'select,[role="combobox"]'
                : role === 'checkbox'
                  ? 'input[type="checkbox"],[role="checkbox"]'
                  : role === 'radio'
                    ? 'input[type="radio"],[role="radio"]'
                    : '[role="' + escapeAttrVal(role) + '"]';
      try {
        counts.role = Array.from(document.querySelectorAll(roleSelector)).filter((n) => {
          if (inferDomRole(n) !== role) return false;
          return getAccessibleName(n).toLowerCase().includes(needle);
        }).length;
      } catch {
        // ignore invalid role selector
      }
    }
    if (snap.text && snap.text.trim().length > 0 && snap.text.trim().length <= 50) {
      const needle = snap.text.trim().toLowerCase();
      counts.text = Array.from(document.querySelectorAll(snap.tag)).filter((n) =>
        (n.innerText || n.textContent || '').trim().toLowerCase().includes(needle),
      ).length;
    }
    return counts;
  }

  function snapshotElement(el) {
    const tag = el.tagName ? el.tagName.toLowerCase() : 'div';
    const rawText = (el.innerText || el.textContent || '').trim();
    const snap = {
      tag,
      id: el.id || undefined,
      testId: el.getAttribute('data-testid') || undefined,
      customTestAttr: getCustomTestAttr(el),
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
    snap.matchCounts = computeMatchCounts(el, snap);
    return snap;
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
