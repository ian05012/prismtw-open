"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

const RAIL_KEY = "prismtw_rail_expanded_v1";
const RECENT_KEY = "prismtw_recent_searches_v1";

interface WorkspaceContextValue {
  railExpanded: boolean;
  toggleRail: () => void;
  mobileSearchOpen: boolean;
  openMobileSearch: () => void;
  closeMobileSearch: () => void;
  recentSearches: string[];
  addRecentSearch: (stockId: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  railExpanded: false,
  toggleRail: () => {},
  mobileSearchOpen: false,
  openMobileSearch: () => {},
  closeMobileSearch: () => {},
  recentSearches: [],
  addRecentSearch: () => {},
});

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [railExpanded, setRailExpanded] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    try {
      const savedRail = window.localStorage.getItem(RAIL_KEY);
      if (savedRail === "1") setRailExpanded(true);
      const savedRecent = window.localStorage.getItem(RECENT_KEY);
      if (savedRecent) {
        const parsed = JSON.parse(savedRecent);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.filter((x) => typeof x === "string").slice(0, 6));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleRail = useCallback(() => {
    setRailExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(RAIL_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const openMobileSearch = useCallback(() => setMobileSearchOpen(true), []);
  const closeMobileSearch = useCallback(() => setMobileSearchOpen(false), []);

  const addRecentSearch = useCallback((stockId: string) => {
    setRecentSearches((prev) => {
      const next = [stockId, ...prev.filter((id) => id !== stockId)].slice(0, 6);
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        railExpanded,
        toggleRail,
        mobileSearchOpen,
        openMobileSearch,
        closeMobileSearch,
        recentSearches,
        addRecentSearch,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
