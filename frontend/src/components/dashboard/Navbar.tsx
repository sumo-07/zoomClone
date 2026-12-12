"use client";

import React from "react";
import {
  ClockIcon,
  HomeIcon,
  SettingsIcon,
  ZoomLogoIcon,
} from "@/components/Icons";
import styles from "./Navbar.module.css";

export type DashboardTab = "home" | "meetings";

interface NavbarProps {
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  onOpenSettings: () => void;
}

export function Navbar({ activeTab, onTabChange, onOpenSettings }: NavbarProps) {
  return (
    <header className={styles.navbar}>
      <div className={styles.brand}>
        <ZoomLogoIcon size={28} />
        <span className={styles.brandName}>zoom</span>
        <span className={styles.brandTag}>Workplace</span>
      </div>

      <nav className={styles.tabs} aria-label="Main navigation">
        <button
          type="button"
          className={`${styles.tab} ${activeTab === "home" ? styles.tabActive : ""}`}
          onClick={() => onTabChange("home")}
        >
          <HomeIcon size={16} />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`${styles.tab} ${activeTab === "meetings" ? styles.tabActive : ""}`}
          onClick={() => onTabChange("meetings")}
        >
          <ClockIcon size={16} />
          <span>Meetings</span>
        </button>
      </nav>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={onOpenSettings}
          title="Settings"
          aria-label="Settings"
        >
          <SettingsIcon size={18} />
        </button>
        <div className={styles.avatarWrap} title="Alex Morgan (Available)">
          AM
          <span className={styles.statusDot} aria-hidden="true" />
        </div>
      </div>
    </header>
  );
}
