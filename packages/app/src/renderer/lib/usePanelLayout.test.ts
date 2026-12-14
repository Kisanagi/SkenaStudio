import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PANEL_LAYOUT,
  PANEL_LIMITS,
  clampBottomHeight,
  clampSidebarWidth,
  parseStoredPanelLayout,
} from './usePanelLayout.js';

describe('panel layout helpers', () => {
  it('clamps sidebar width within min/max and viewport bounds', () => {
    expect(clampSidebarWidth(50, 1280)).toBe(PANEL_LIMITS.sidebarMin);
    expect(clampSidebarWidth(320, 1280)).toBe(320);
    expect(clampSidebarWidth(900, 1280)).toBe(PANEL_LIMITS.sidebarMax);
    expect(clampSidebarWidth(400, 600)).toBe(280);
  });

  it('clamps bottom panel height within min and available viewport height', () => {
    expect(clampBottomHeight(40, 800, false)).toBe(PANEL_LIMITS.bottomMin);
    expect(clampBottomHeight(300, 800, false)).toBe(300);
    expect(clampBottomHeight(900, 800, false)).toBe(800 - 44 - 140);
    expect(clampBottomHeight(900, 800, true)).toBe(800 - 44 - 36 - 140);
  });

  it('parses stored panel layout safely and falls back on malformed JSON', () => {
    expect(parseStoredPanelLayout(null)).toEqual(DEFAULT_PANEL_LAYOUT);
    expect(parseStoredPanelLayout('{bad-json')).toEqual(DEFAULT_PANEL_LAYOUT);
    expect(
      parseStoredPanelLayout(
        JSON.stringify({
          sidebarWidth: 340,
          sidebarCollapsed: true,
          bottomHeight: 280,
          bottomCollapsed: false,
        }),
      ),
    ).toEqual({
      sidebarWidth: 340,
      sidebarCollapsed: true,
      bottomHeight: 280,
      bottomCollapsed: false,
      bottomMaximized: false,
    });
  });
});
