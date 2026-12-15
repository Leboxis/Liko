import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  IconCategory,
  IconCategoryFilled,
  IconFolder,
  IconFolderFilled,
  IconSettings,
  IconSettingsFilled,
  IconStar,
  IconStarFilled,
  IconUser,
  IconUserFilled,
} from '@tabler/icons-react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { normalizeRefreshRate } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { usePrefsStore } from '@/stores/prefsStore';

export type MobileTab = 'settings' | 'categories' | 'drive' | 'favorites' | 'profile';

interface TabDef {
  id: MobileTab;
  label: string;
  Icon: typeof IconFolder;
  ActiveIcon: typeof IconFolderFilled;
}

export const MOBILE_TABS: TabDef[] = [
  { id: 'settings', label: 'Réglages', Icon: IconSettings, ActiveIcon: IconSettingsFilled },
  { id: 'categories', label: 'Catégories', Icon: IconCategory, ActiveIcon: IconCategoryFilled },
  { id: 'drive', label: 'Drive', Icon: IconFolder, ActiveIcon: IconFolderFilled },
  { id: 'favorites', label: 'Favoris', Icon: IconStar, ActiveIcon: IconStarFilled },
  { id: 'profile', label: 'Profil', Icon: IconUser, ActiveIcon: IconUserFilled },
];

interface FloatingTabBarProps {
  activeTab: MobileTab;
  onSelect: (tab: MobileTab) => void;
  trashCount?: number;
}

const PAD_PX = 6;

/**
 * iOS 26 Liquid Glass interactive slidable tab bar.
 * Supports both direct tap and continuous horizontal finger-scrubbing across tabs.
 */
export const FloatingTabBar = memo(function FloatingTabBar({ activeTab, onSelect, trashCount = 0 }: FloatingTabBarProps) {
  const refreshRate = normalizeRefreshRate(usePrefsStore((s) => s.prefs.refresh_rate));
  const reduced = useReducedMotion();

  const navRef = useRef<HTMLElement>(null);
  const draggingRef = useRef(false);
  const didSlideRef = useRef(false);
  const startXRef = useRef(0);

  const [isSliding, setIsSliding] = useState(false);
  const [previewTab, setPreviewTab] = useState<MobileTab | null>(null);
  const [slotWidth, setSlotWidth] = useState(0);

  const displayedTab = previewTab ?? activeTab;
  const displayedIdx = Math.max(
    0,
    MOBILE_TABS.findIndex((t) => t.id === displayedTab),
  );
  const activeIdx = Math.max(
    0,
    MOBILE_TABS.findIndex((t) => t.id === activeTab),
  );

  const rawX = useMotionValue(0);
  const springX = useSpring(
    rawX,
    reduced
      ? { stiffness: 1000, damping: 100 }
      : refreshRate === '60hz'
        ? { stiffness: 360, damping: 34, mass: 0.9 }
        : { stiffness: 520, damping: 36, mass: 0.72 },
  );

  const measure = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    const inner = Math.max(0, el.clientWidth - PAD_PX * 2);
    const nextSlot = inner / MOBILE_TABS.length;
    setSlotWidth(nextSlot);
    if (!draggingRef.current) {
      rawX.set(activeIdx * nextSlot);
    }
  }, [activeIdx, rawX]);

  useEffect(() => {
    measure();
    const el = navRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  useEffect(() => {
    if (!draggingRef.current && slotWidth > 0) {
      rawX.set(activeIdx * slotWidth);
    }
  }, [activeIdx, slotWidth, rawX]);

  const computeFromClientX = (clientX: number): { x: number; index: number } | null => {
    const el = navRef.current;
    if (!el || !Number.isFinite(clientX)) return null;
    const rect = el.getBoundingClientRect();
    const innerWidth = Math.max(1, rect.width - PAD_PX * 2);
    const w = innerWidth / MOBILE_TABS.length;
    const rel = clientX - rect.left - PAD_PX;
    const clampedIndex = Math.max(
      0,
      Math.min(MOBILE_TABS.length - 1, Math.floor(rel / w)),
    );
    const maxOffset = innerWidth - w;
    const clampedX = Math.max(0, Math.min(maxOffset, rel - w / 2));
    return { x: clampedX, index: clampedIndex };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!Number.isFinite(e.clientX)) return;
    draggingRef.current = true;
    didSlideRef.current = false;
    startXRef.current = e.clientX;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!draggingRef.current) return;
    if (!Number.isFinite(e.clientX)) return;
    const dx = Math.abs(e.clientX - startXRef.current);
    if (!didSlideRef.current) {
      if (dx < 6) return;
      didSlideRef.current = true;
      setIsSliding(true);
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore if pointer already released
      }
    }

    const pos = computeFromClientX(e.clientX);
    if (!pos) return;
    rawX.set(pos.x);
    const nextTab = MOBILE_TABS[pos.index].id;
    if (nextTab !== previewTab) {
      setPreviewTab(nextTab);
    }
  };

  const finishSlide = (e: React.PointerEvent<HTMLElement>, commit: boolean) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (didSlideRef.current) {
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture?.(e.pointerId);
        }
      } catch {
        // ignore
      }
    }

    const wasSliding = didSlideRef.current;
    setIsSliding(false);

    if (wasSliding && commit) {
      const pos = computeFromClientX(e.clientX);
      const targetTab = pos ? MOBILE_TABS[pos.index].id : previewTab ?? activeTab;
      const targetIdx = MOBILE_TABS.findIndex((t) => t.id === targetTab);
      if (slotWidth > 0 && targetIdx >= 0) {
        rawX.set(targetIdx * slotWidth);
      }
      setPreviewTab(null);
      if (targetTab !== activeTab) {
        onSelect(targetTab);
      }
      window.setTimeout(() => {
        didSlideRef.current = false;
      }, 0);
    } else {
      didSlideRef.current = false;
      setPreviewTab(null);
      if (slotWidth > 0) rawX.set(activeIdx * slotWidth);
    }
  };

  const isCenterDisplayed = displayedTab === 'drive';

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3"
      style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}
    >
      <nav
        ref={navRef}
        aria-label="Navigation principale"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishSlide(e, true)}
        onPointerCancel={(e) => finishSlide(e, false)}
        style={{ touchAction: 'none' }}
        className="pointer-events-auto liko-dock-glass relative flex w-full max-w-[366px] items-center justify-between rounded-full border border-border-default p-[6px] select-none"
      >
        {/* iOS 26 Liquid Glass Sliding Lens Capsule */}
        <motion.span
          aria-hidden="true"
          data-testid="tab-slider-lens"
          style={{
            x: slotWidth > 0 ? springX : undefined,
            width: slotWidth > 0 ? slotWidth : `${100 / MOBILE_TABS.length}%`,
            left: slotWidth > 0 ? PAD_PX : `${(displayedIdx * 100) / MOBILE_TABS.length}%`,
          }}
          animate={{
            scale: isSliding ? 1.07 : 1,
          }}
          transition={
            reduced
              ? { duration: 0.01 }
              : { type: 'spring', stiffness: 480, damping: 30 }
          }
          className={cn(
            'pointer-events-none absolute top-[6px] bottom-[6px] z-0 rounded-full border transition-colors duration-150 will-change-transform',
            isSliding
              ? 'bg-surface/90 border-border-strong shadow-[0_6px_20px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.28)]'
              : isCenterDisplayed
                ? 'bg-[var(--user-accent)]/14 border-[var(--user-accent)]/30'
                : 'bg-surface border-border-subtle shadow-[var(--shadow-xs)]',
          )}
        />

        {MOBILE_TABS.map(({ id, label, Icon, ActiveIcon }) => {
          const active = displayedTab === id;
          const isCenter = id === 'drive';
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              aria-label={label}
              onClick={() => {
                if (didSlideRef.current) {
                  didSlideRef.current = false;
                  return;
                }
                onSelect(id);
              }}
              className={cn(
                'relative z-10 flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full min-h-[48px] px-1 transition-transform duration-[90ms] active:scale-[0.93] cursor-pointer',
                active ? 'text-ink' : 'text-ink-secondary',
              )}
            >
              <span className="relative flex size-6 items-center justify-center">
                {active ? (
                  <ActiveIcon
                    size={isCenter ? 21 : 20}
                    style={isCenter ? { color: 'var(--user-accent)' } : undefined}
                  />
                ) : (
                  <Icon size={isCenter ? 21 : 20} stroke={1.7} />
                )}
                {id === 'profile' && trashCount > 0 && !active && (
                  <span className="absolute right-0 top-0 size-1.5 rounded-full bg-[var(--user-accent)]" />
                )}
              </span>
              <span
                className={cn(
                  'text-[10px] leading-[1.25] tracking-[-0.01em] truncate max-w-[64px]',
                  active ? 'font-semibold' : 'font-medium',
                )}
                style={active && isCenter ? { color: 'var(--user-accent)' } : undefined}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
});
