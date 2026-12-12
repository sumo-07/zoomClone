"use client";

import React, { useEffect, useRef } from "react";
import {
  BellIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
  SearchIcon,
} from "@/components/Icons";
import styles from "./Navbar.module.css";

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onNavigateBack?: () => void;
  onNavigateForward?: () => void;
  onHistoryClick?: () => void;
  onOpenSettings?: () => void;
}

export function Navbar({
  searchQuery,
  onSearchChange,
  onNavigateBack,
  onNavigateForward,
  onHistoryClick,
  onOpenSettings,
}: NavbarProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <header className={styles.navbar}>
      <div className={styles.left}>
        <div className={styles.brand}>
          <span className={styles.brandWordmark}>zoom</span>
          <span className={styles.brandWorkplace}>Workplace</span>
        </div>

        <nav className={styles.navLinks} aria-label="Product links">
          <button type="button" className={styles.navLink}>
            <span>Discover products</span>
            <ChevronDownIcon size={13} />
          </button>
          <button type="button" className={styles.navLink}>
            <span>Pricing</span>
          </button>
        </nav>
      </div>

      <div className={styles.center}>
        <div className={styles.historyNav}>
          <button
            type="button"
            className={styles.navIconBtn}
            onClick={onNavigateBack}
            aria-label="Back"
            title="Back"
          >
            <ChevronLeftIcon size={16} />
          </button>
          <button
            type="button"
            className={styles.navIconBtn}
            onClick={onNavigateForward}
            aria-label="Forward"
            title="Forward"
          >
            <ChevronRightIcon size={16} />
          </button>
          <button
            type="button"
            className={styles.navIconBtn}
            onClick={onHistoryClick}
            aria-label="Recent meetings"
            title="Recent meetings"
          >
            <ClockIcon size={16} />
          </button>
        </div>

        <div className={styles.searchWrap}>
          <SearchIcon size={15} className={styles.searchIcon} />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search (Ctrl+K)"
            aria-label="Search meetings"
            className={styles.searchInput}
          />
          {searchQuery && (
            <button
              type="button"
              className={styles.clearBtn}
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
            >
              <CloseIcon size={13} />
            </button>
          )}
        </div>
      </div>

      <div className={styles.right}>
        <button type="button" className={styles.adminLink}>
          Admin Center
        </button>
        <button type="button" className={styles.downloadBtn}>
          Download
        </button>
        <button type="button" className={styles.upgradeBtn}>
          Upgrade
        </button>
        <button
          type="button"
          className={styles.bellBtn}
          aria-label="Notifications"
          title="Notifications"
        >
          <BellIcon size={18} />
        </button>
        <button
          type="button"
          className={styles.avatarBtn}
          onClick={onOpenSettings}
          title="Alex Morgan (Available)"
          aria-label="Alex Morgan profile and settings"
        >
          AM
          <span className={styles.statusDot} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
