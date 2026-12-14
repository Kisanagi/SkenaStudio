import { useCallback, useEffect, useState } from 'react';

export interface PanelLayoutState {
  sidebarWidth: number;
  sidebarCollapsed: boolean;
  bottomHeight: number;
  bottomCollapsed: boolean;
  bottomMaximized: boolean;
}

export const PANEL_LIMITS = {
  sidebarDefault: 260,
  sidebarMin: 180,
  sidebarMax: 520,
  sidebarCollapsedWidth: 34,
  bottomDefault: 240,
  bottomMin: 110,
  bottomCollapsedHeight: 33,
  minEditorWidth: 320,
  minEditorHeight: 140,
  topBarHeight: 44,
  trustBannerHeight: 36,
} as const;

export const DEFAULT_PANEL_LAYOUT: PanelLayoutState = {
  sidebarWidth: PANEL_LIMITS.sidebarDefault,
  sidebarCollapsed: false,
  bottomHeight: PANEL_LIMITS.bottomDefault,
  bottomCollapsed: false,
  bottomMaximized: false,
};

const STORAGE_KEY = 'skena:panel-layout:v1';

export function clampSidebarWidth(width: number, viewportWidth: number): number {
  const dynamicMax = Math.max(
    PANEL_LIMITS.sidebarMin,
    Math.min(PANEL_LIMITS.sidebarMax, viewportWidth - PANEL_LIMITS.minEditorWidth),
  );
  return Math.round(Math.min(dynamicMax, Math.max(PANEL_LIMITS.sidebarMin, width)));
}

export function clampBottomHeight(
  height: number,
  viewportHeight: number,
  hasTrustBanner = false,
): number {
  const reservedTop =
    PANEL_LIMITS.topBarHeight + (hasTrustBanner ? PANEL_LIMITS.trustBannerHeight : 0);
  const dynamicMax = Math.max(
    PANEL_LIMITS.bottomMin,
    Math.floor(viewportHeight - reservedTop - PANEL_LIMITS.minEditorHeight),
  );
  return Math.round(Math.min(dynamicMax, Math.max(PANEL_LIMITS.bottomMin, height)));
}

export function parseStoredPanelLayout(raw: string | null): PanelLayoutState {
  if (!raw) return { ...DEFAULT_PANEL_LAYOUT };
  try {
    const parsed = JSON.parse(raw) as Partial<PanelLayoutState>;
    return {
      sidebarWidth:
        typeof parsed.sidebarWidth === 'number' && Number.isFinite(parsed.sidebarWidth)
          ? parsed.sidebarWidth
          : DEFAULT_PANEL_LAYOUT.sidebarWidth,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      bottomHeight:
        typeof parsed.bottomHeight === 'number' && Number.isFinite(parsed.bottomHeight)
          ? parsed.bottomHeight
          : DEFAULT_PANEL_LAYOUT.bottomHeight,
      bottomCollapsed: Boolean(parsed.bottomCollapsed),
      bottomMaximized: false,
    };
  } catch {
    return { ...DEFAULT_PANEL_LAYOUT };
  }
}

export type ActiveResizer = 'sidebar' | 'bottom' | null;

export function usePanelLayout(hasTrustBanner: boolean) {
  const [layout, setLayout] = useState<PanelLayoutState>(() => {
    try {
      return parseStoredPanelLayout(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      return { ...DEFAULT_PANEL_LAYOUT };
    }
  });
  const [activeResizer, setActiveResizer] = useState<ActiveResizer>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          sidebarWidth: layout.sidebarWidth,
          sidebarCollapsed: layout.sidebarCollapsed,
          bottomHeight: layout.bottomHeight,
          bottomCollapsed: layout.bottomCollapsed,
        }),
      );
    } catch {
      // Ignore storage quota or restricted context errors
    }
  }, [layout.sidebarWidth, layout.sidebarCollapsed, layout.bottomHeight, layout.bottomCollapsed]);

  useEffect(() => {
    const onResize = () => {
      setLayout((prev) => ({
        ...prev,
        sidebarWidth: clampSidebarWidth(prev.sidebarWidth, window.innerWidth),
        bottomHeight: clampBottomHeight(prev.bottomHeight, window.innerHeight, hasTrustBanner),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [hasTrustBanner]);

  useEffect(() => {
    if (!activeResizer) return;

    const handlePointerMove = (event: PointerEvent) => {
      if (activeResizer === 'sidebar') {
        const nextWidth = clampSidebarWidth(event.clientX, window.innerWidth);
        setLayout((prev) => ({
          ...prev,
          sidebarWidth: nextWidth,
          sidebarCollapsed: false,
        }));
      } else {
        const rawHeight = window.innerHeight - event.clientY;
        const nextHeight = clampBottomHeight(rawHeight, window.innerHeight, hasTrustBanner);
        setLayout((prev) => ({
          ...prev,
          bottomHeight: nextHeight,
          bottomCollapsed: false,
          bottomMaximized: false,
        }));
      }
    };

    const handlePointerUp = () => {
      setActiveResizer(null);
    };

    document.body.classList.add('is-resizing', `is-resizing-${activeResizer}`);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      document.body.classList.remove('is-resizing', `is-resizing-${activeResizer}`);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [activeResizer, hasTrustBanner]);

  const startSidebarResize = useCallback((event: React.PointerEvent) => {
    event.preventDefault();
    setActiveResizer('sidebar');
  }, []);

  const startBottomResize = useCallback((event: React.PointerEvent) => {
    event.preventDefault();
    setActiveResizer('bottom');
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setLayout((prev) => ({
      ...prev,
      sidebarCollapsed: !prev.sidebarCollapsed,
    }));
  }, []);

  const resetSidebarWidth = useCallback(() => {
    setLayout((prev) => ({
      ...prev,
      sidebarWidth: clampSidebarWidth(PANEL_LIMITS.sidebarDefault, window.innerWidth),
      sidebarCollapsed: false,
    }));
  }, []);

  const toggleBottomCollapsed = useCallback(() => {
    setLayout((prev) => ({
      ...prev,
      bottomCollapsed: !prev.bottomCollapsed,
      bottomMaximized: false,
    }));
  }, []);

  const expandBottomPanel = useCallback(() => {
    setLayout((prev) => (prev.bottomCollapsed ? { ...prev, bottomCollapsed: false } : prev));
  }, []);

  const toggleBottomMaximized = useCallback(() => {
    setLayout((prev) => ({
      ...prev,
      bottomCollapsed: false,
      bottomMaximized: !prev.bottomMaximized,
    }));
  }, []);

  const resetBottomHeight = useCallback(() => {
    setLayout((prev) => ({
      ...prev,
      bottomHeight: clampBottomHeight(
        PANEL_LIMITS.bottomDefault,
        window.innerHeight,
        hasTrustBanner,
      ),
      bottomCollapsed: false,
      bottomMaximized: false,
    }));
  }, [hasTrustBanner]);

  const effectiveSidebarWidth = layout.sidebarCollapsed
    ? PANEL_LIMITS.sidebarCollapsedWidth
    : clampSidebarWidth(
        layout.sidebarWidth,
        typeof window === 'undefined' ? 1280 : window.innerWidth,
      );

  const effectiveBottomHeight = layout.bottomCollapsed
    ? PANEL_LIMITS.bottomCollapsedHeight
    : layout.bottomMaximized
      ? clampBottomHeight(
          Math.floor((typeof window === 'undefined' ? 800 : window.innerHeight) * 0.65),
          typeof window === 'undefined' ? 800 : window.innerHeight,
          hasTrustBanner,
        )
      : clampBottomHeight(
          layout.bottomHeight,
          typeof window === 'undefined' ? 800 : window.innerHeight,
          hasTrustBanner,
        );

  return {
    layout,
    activeResizer,
    effectiveSidebarWidth,
    effectiveBottomHeight,
    startSidebarResize,
    startBottomResize,
    toggleSidebarCollapsed,
    resetSidebarWidth,
    toggleBottomCollapsed,
    expandBottomPanel,
    toggleBottomMaximized,
    resetBottomHeight,
  };
}
