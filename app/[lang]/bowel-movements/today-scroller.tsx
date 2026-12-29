'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

// Scrolls sideways when its content doesn't fit, starting with today (the
// element marked data-today) in the middle if it's there
export function TodayScroller({ className, children }: { className: string; children: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = scroller.current;
    const today = element?.querySelector<HTMLElement>('[data-today]');
    if (element && today) element.scrollLeft = today.offsetLeft - element.clientWidth / 2;
  }, []);

  return (
    <div ref={scroller} className={`relative overflow-x-auto ${className}`}>
      {children}
    </div>
  );
}
