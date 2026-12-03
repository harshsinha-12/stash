"use client";

import { useCallback, useSyncExternalStore } from "react";

export const SIDEBAR_STORAGE_KEY = "stash.sidebar";

/**
 * Runs before first paint (inlined in the root layout) so a collapsed
 * sidebar never flashes open. Keep it dependency-free.
 */
export const SIDEBAR_INIT_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(
  SIDEBAR_STORAGE_KEY,
)})==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`;

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return document.documentElement.dataset.sidebar === "collapsed";
}

function getServerSnapshot() {
  return false;
}

export function setSidebarCollapsed(collapsed: boolean) {
  const root = document.documentElement;
  if (collapsed) root.dataset.sidebar = "collapsed";
  else delete root.dataset.sidebar;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "collapsed" : "expanded");
  } catch {
    // Storage can be unavailable (private mode); the in-memory state still works.
  }
  listeners.forEach((listener) => listener());
}

/** Desktop sidebar collapsed state, persisted across visits. */
export function useSidebarCollapsed() {
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const toggle = useCallback(() => setSidebarCollapsed(!getSnapshot()), []);
  return { collapsed, toggle };
}
