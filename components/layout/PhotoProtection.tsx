'use client';

import { useEffect } from 'react';

export default function PhotoProtection() {
  useEffect(() => {
    function shouldProtect(target: EventTarget | null): boolean {
      if (window.location.pathname.startsWith('/admin')) {
        return false;
      }
      if (!(target instanceof Element)) {
        return false;
      }
      return Boolean(
        target.closest('[data-photo-guard]') || target.tagName === 'IMG'
      );
    }

    function handleContextMenu(e: MouseEvent) {
      if (shouldProtect(e.target)) {
        e.preventDefault();
      }
    }

    function handleDragStart(e: DragEvent) {
      if (shouldProtect(e.target)) {
        e.preventDefault();
      }
    }

    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('dragstart', handleDragStart, true);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('dragstart', handleDragStart, true);
    };
  }, []);

  return null;
}