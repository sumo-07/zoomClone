"use client";

import React from "react";
import {
  CalendarIcon,
  ChatIcon,
  ContactsIcon,
  HomeIcon,
  MoreAppsIcon,
  SettingsIcon,
} from "@/components/Icons";
import styles from "./SideRail.module.css";

export type RailSection = "home" | "chat" | "calendar" | "contacts" | "more";

interface SideRailProps {
  activeSection: RailSection | null;
  onSelectSection: (section: RailSection) => void;
  onOpenSettings: () => void;
}

export function SideRail({
  activeSection,
  onSelectSection,
  onOpenSettings,
}: SideRailProps) {
  return (
    <aside className={styles.rail} aria-label="Workspace navigation">
      <nav className={styles.topGroup}>
        <button
          type="button"
          className={`${styles.item} ${activeSection === "home" ? styles.itemActive : ""}`}
          onClick={() => onSelectSection("home")}
          aria-current={activeSection === "home" ? "page" : undefined}
        >
          <span className={styles.iconWrap}>
            <HomeIcon size={20} />
          </span>
          <span className={styles.label}>Home</span>
        </button>

        <button
          type="button"
          className={`${styles.item} ${activeSection === "chat" ? styles.itemActive : ""}`}
          onClick={() => onSelectSection("chat")}
          aria-current={activeSection === "chat" ? "page" : undefined}
        >
          <span className={styles.iconWrap}>
            <ChatIcon size={20} />
          </span>
          <span className={styles.label}>Chat</span>
        </button>

        <button
          type="button"
          className={`${styles.item} ${activeSection === "calendar" ? styles.itemActive : ""}`}
          onClick={() => onSelectSection("calendar")}
          aria-current={activeSection === "calendar" ? "page" : undefined}
        >
          <span className={styles.iconWrap}>
            <CalendarIcon size={20} />
          </span>
          <span className={styles.label}>Calendar</span>
        </button>

        <button
          type="button"
          className={`${styles.item} ${activeSection === "contacts" ? styles.itemActive : ""}`}
          onClick={() => onSelectSection("contacts")}
          aria-current={activeSection === "contacts" ? "page" : undefined}
        >
          <span className={styles.iconWrap}>
            <ContactsIcon size={20} />
          </span>
          <span className={styles.label}>Contacts</span>
        </button>

        <button
          type="button"
          className={`${styles.item} ${activeSection === "more" ? styles.itemActive : ""}`}
          onClick={() => onSelectSection("more")}
          aria-current={activeSection === "more" ? "page" : undefined}
        >
          <span className={styles.iconWrap}>
            <MoreAppsIcon size={20} />
          </span>
          <span className={styles.label}>More</span>
        </button>
      </nav>

      <div className={styles.bottomGroup}>
        <button
          type="button"
          className={styles.item}
          onClick={onOpenSettings}
        >
          <span className={styles.iconWrap}>
            <SettingsIcon size={20} />
          </span>
          <span className={styles.label}>Settings</span>
        </button>
      </div>
    </aside>
  );
}
