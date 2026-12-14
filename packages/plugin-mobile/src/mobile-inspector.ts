import type { SelectorCandidate } from '@skena/schema';
import { XMLParser } from 'fast-xml-parser';

export interface MobileUiElement {
  id: string;
  tag: string;
  text: string;
  contentDesc: string;
  resourceId: string;
  bounds: string;
  xpath: string;
  selectors: SelectorCandidate[];
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  preserveOrder: true,
});

const MAX_INSPECTED_NODES = 150;

function buildMobileSelectors(attrs: {
  contentDesc: string;
  resourceId: string;
  text: string;
  xpath: string;
}): SelectorCandidate[] {
  const candidates: SelectorCandidate[] = [];
  if (attrs.contentDesc) {
    candidates.push({ type: 'label', value: attrs.contentDesc, score: 0.98 });
  }
  if (attrs.resourceId) {
    candidates.push({ type: 'id', value: attrs.resourceId, score: 0.92 });
  }
  if (attrs.text && attrs.text.length <= 60) {
    candidates.push({ type: 'text', value: attrs.text, score: 0.78 });
  }
  candidates.push({ type: 'xpath', value: attrs.xpath, score: 0.6 });
  return candidates.sort((a, b) => b.score - a.score);
}

export function parseMobilePageSource(xml: string): MobileUiElement[] {
  if (!xml.trim()) return [];
  const tree = xmlParser.parse(xml) as Array<Record<string, unknown>>;
  const elements: MobileUiElement[] = [];

  const walk = (nodes: Array<Record<string, unknown>>, parentPath: string) => {
    const tagCounts = new Map<string, number>();

    for (const node of nodes) {
      if (elements.length >= MAX_INSPECTED_NODES) return;
      const tag = Object.keys(node).find((k) => k !== ':@' && k !== '#text');
      if (!tag) continue;

      const idx = (tagCounts.get(tag) ?? 0) + 1;
      tagCounts.set(tag, idx);
      const xpath = `${parentPath}/${tag}[${idx}]`;

      const rawAttrs = (node[':@'] as Record<string, string> | undefined) ?? {};
      const text = rawAttrs['@_text'] ?? rawAttrs['@_label'] ?? rawAttrs['@_value'] ?? '';
      const contentDesc = rawAttrs['@_content-desc'] ?? rawAttrs['@_name'] ?? '';
      const resourceId = rawAttrs['@_resource-id'] ?? '';
      let bounds = rawAttrs['@_bounds'] ?? '';
      if (!bounds && rawAttrs['@_x'] !== undefined && rawAttrs['@_y'] !== undefined) {
        const x = Number(rawAttrs['@_x']) || 0;
        const y = Number(rawAttrs['@_y']) || 0;
        const w = Number(rawAttrs['@_width']) || 0;
        const h = Number(rawAttrs['@_height']) || 0;
        bounds = `[${x},${y}][${x + w},${y + h}]`;
      }

      if (text || contentDesc || resourceId) {
        const cleanName = (contentDesc || resourceId.split('/').pop() || text || tag)
          .replace(/[^a-zA-Z0-9]+/g, '')
          .slice(0, 32);
        elements.push({
          id: `mob${cleanName || elements.length + 1}`,
          tag,
          text,
          contentDesc,
          resourceId,
          bounds,
          xpath,
          selectors: buildMobileSelectors({ contentDesc, resourceId, text, xpath }),
        });
      }

      const children = node[tag];
      if (Array.isArray(children)) {
        walk(children as Array<Record<string, unknown>>, xpath);
      }
    }
  };

  walk(tree, '');
  return elements;
}
