"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BellIcon,
  CalendarIcon,
  ChatIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
  DownloadTrayIcon,
  MoreAppsIcon,
  NotesIcon,
  ParticipantsIcon,
  SearchIcon,
  SparklesIcon,
  VideoFilledIcon,
} from "@/components/Icons";
import { formatMeetingCode, formatMeetingTime, getInitials } from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./Navbar.module.css";

interface DiscoverCategory {
  id: string;
  label: string;
  title: string;
  description: string;
  products: string[];
}

const DISCOVER_CATEGORIES: DiscoverCategory[] = [
  {
    id: "workplace",
    label: "Zoom Workplace",
    title: "Zoom Workplace",
    description: "Collaboration tools in an AI-first work platform.",
    products: [
      "Meetings",
      "Hub",
      "Chat",
      "Video Management",
      "Phone",
      "Rooms",
      "Mail & Calendar",
      "Workspace Reservation",
      "Scheduler",
      "Digital Signage",
      "Canvas",
      "Visitor Management",
      "Whiteboard",
      "Workvivo",
      "Clips",
    ],
  },
  {
    id: "business",
    label: "Zoom Business Services",
    title: "Zoom Business Services",
    description: "Customer engagement and revenue solutions built to scale.",
    products: [
      "Zoom Contact Center",
      "Zoom Virtual Agent",
      "Zoom Revenue Accelerator",
      "Zoom Events",
      "Zoom Webinars",
      "Zoom Sessions",
      "Quality Management",
      "Workforce Management",
    ],
  },
  {
    id: "ai",
    label: "Zoom AI",
    title: "Zoom AI Companion",
    description: "Work smarter with generative AI across meetings, chat, and notes.",
    products: [
      "AI Companion",
      "Meeting Summary",
      "My Notes",
      "Smart Recording",
      "Team Chat Compose",
      "Mail Compose",
      "Whiteboard Generation",
      "Custom AI Studio",
    ],
  },
  {
    id: "developers",
    label: "Developers",
    title: "Developer Platform",
    description: "Build custom video, audio, and workflow apps with Zoom SDKs.",
    products: [
      "Meeting SDK",
      "Video SDK",
      "REST APIs",
      "Webhooks",
      "Zoom Apps SDK",
      "Chatbot Framework",
      "QSS Telemetry",
      "Documentation",
    ],
  },
  {
    id: "apps",
    label: "Apps and Integrations",
    title: "Zoom App Marketplace",
    description: "Connect your favorite productivity, CRM, and calendar tools.",
    products: [
      "Google Workspace",
      "Microsoft 365",
      "Slack",
      "Salesforce",
      "Jira & Confluence",
      "Notion",
      "Asana",
      "HubSpot",
    ],
  },
];

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  meetings?: Meeting[];
  onJoinOrStart?: (code: string) => void;
  onLogoClick?: () => void;
  onNavigateBack?: () => void;
  onNavigateForward?: () => void;
  onHistoryClick?: () => void;
  onOpenSettings?: () => void;
  profileName?: string;
}

export function Navbar({
  searchQuery,
  onSearchChange,
  meetings = [],
  onJoinOrStart,
  onLogoClick,
  onNavigateBack,
  onNavigateForward,
  onHistoryClick,
  onOpenSettings,
  profileName = "Alex Morgan",
}: NavbarProps) {
  const [showDiscover, setShowDiscover] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState("workplace");
  const [showSearchModal, setShowSearchModal] = useState(false);

  const discoverRef = useRef<HTMLDivElement>(null);
  const modalInputRef = useRef<HTMLInputElement>(null);

  const activeCategory = useMemo(
    () =>
      DISCOVER_CATEGORIES.find((c) => c.id === activeCategoryId) ??
      DISCOVER_CATEGORIES[0],
    [activeCategoryId]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? meetings.filter((m) => {
          const titleMatch = m.title.toLowerCase().includes(q);
          const hostMatch = (m.host_name ?? "Alex Morgan")
            .toLowerCase()
            .includes(q);
          const codeMatch = m.code
            .replace(/\s+/g, "")
            .toLowerCase()
            .includes(q.replace(/\s+/g, ""));
          return titleMatch || hostMatch || codeMatch;
        })
      : meetings;
    return list.slice(0, 8);
  }, [meetings, searchQuery]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setShowDiscover(false);
        setShowSearchModal(true);
      } else if (event.key === "Escape") {
        setShowDiscover(false);
        setShowSearchModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (showSearchModal) {
      requestAnimationFrame(() => modalInputRef.current?.focus());
    }
  }, [showSearchModal]);

  useEffect(() => {
    if (!showDiscover) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        discoverRef.current &&
        !discoverRef.current.contains(event.target as Node)
      ) {
        setShowDiscover(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [showDiscover]);

  const renderProductIcon = (index: number) => {
    const mod = index % 5;
    if (mod === 0) return <VideoFilledIcon size={15} />;
    if (mod === 1) return <ChatIcon size={15} />;
    if (mod === 2) return <CalendarIcon size={15} />;
    if (mod === 3) return <ParticipantsIcon size={15} />;
    return <MoreAppsIcon size={15} />;
  };

  return (
    <>
      <header className={styles.navbar}>
        <div className={styles.left}>
          <button
            type="button"
            className={styles.brand}
            onClick={onLogoClick ?? onNavigateBack}
            aria-label="Go to Zoom Workplace Home"
          >
            <span className={styles.brandWordmark}>zoom</span>
            <span className={styles.brandDivider} aria-hidden="true" />
            <span className={styles.brandWorkplace}>Workplace</span>
          </button>

          <nav className={styles.navLinks} aria-label="Product links">
            <div className={styles.discoverWrap} ref={discoverRef}>
              <button
                type="button"
                className={`${styles.navLink} ${showDiscover ? styles.navLinkActive : ""}`}
                onClick={() => setShowDiscover((prev) => !prev)}
                aria-expanded={showDiscover}
                aria-haspopup="true"
              >
                <span>Discover products</span>
                <ChevronDownIcon size={13} />
              </button>

              {showDiscover && (
                <div
                  className={styles.megaMenu}
                  role="dialog"
                  aria-label="Discover Zoom products"
                >
                  <div className={styles.megaBody}>
                    <div className={styles.megaSidebar} role="tablist" aria-label="Product categories">
                      {DISCOVER_CATEGORIES.map((cat) => {
                        const isActive = cat.id === activeCategory.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            className={`${styles.megaCatBtn} ${isActive ? styles.megaCatBtnActive : ""}`}
                            onClick={() => setActiveCategoryId(cat.id)}
                          >
                            <span>{cat.label}</span>
                            <ChevronRightIcon size={14} className={styles.megaCatArrow} />
                          </button>
                        );
                      })}
                    </div>

                    <div className={styles.megaMain}>
                      <div className={styles.megaCenter}>
                        <h2 className={styles.megaTitle}>{activeCategory.title}</h2>
                        <p className={styles.megaDesc}>
                          {activeCategory.description}{" "}
                          <a href="#discover" className={styles.megaLearnLink} onClick={(e) => { e.preventDefault(); setShowDiscover(false); }}>
                            Learn more
                          </a>
                        </p>

                        <div className={styles.productGrid}>
                          {activeCategory.products.map((product, idx) => (
                            <button
                              key={product}
                              type="button"
                              className={styles.productItem}
                              onClick={() => setShowDiscover(false)}
                            >
                              <span className={styles.productIcon}>
                                {renderProductIcon(idx)}
                              </span>
                              <span className={styles.productName}>{product}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className={styles.megaPromo}>
                        <div className={styles.promoArt} aria-hidden="true">
                          <div className={styles.promoBadgeInner}>
                            <NotesIcon size={28} />
                          </div>
                        </div>
                        <div className={styles.promoHeadingRow}>
                          <SparklesIcon size={15} className={styles.promoSparkle} />
                          <h3 className={styles.promoTitle}>My Notes, your AI note taker</h3>
                          <span className={styles.newPill}>NEW</span>
                        </div>
                        <p className={styles.promoText}>
                          Automatically captures, summarizes, and extracts action items from any virtual or in-person meeting.
                        </p>
                        <a
                          href="#my-notes"
                          className={styles.megaLearnLink}
                          onClick={(e) => {
                            e.preventDefault();
                            setShowDiscover(false);
                          }}
                        >
                          Learn more
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className={styles.megaFooter}>
                    <button
                      type="button"
                      className={styles.megaFooterItem}
                      onClick={() => setShowDiscover(false)}
                    >
                      <span className={styles.megaFooterIcon}>
                        <DownloadTrayIcon size={16} />
                      </span>
                      <span className={styles.megaFooterText}>
                        <span className={styles.megaFooterSub}>Install on desktop</span>
                        <span className={styles.megaFooterStrong}>Download center</span>
                      </span>
                    </button>

                    <div className={styles.megaFooterItem}>
                      <span className={styles.megaFooterText}>
                        <span className={styles.megaFooterSub}>Get in touch</span>
                        <span className={styles.megaFooterStrong}>+1.888.799.9666</span>
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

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

          <button
            type="button"
            className={styles.searchTrigger}
            onClick={() => setShowSearchModal(true)}
            aria-label="Search meetings (Ctrl+K)"
          >
            <SearchIcon size={15} className={styles.searchIcon} />
            <span className={styles.searchPlaceholder}>
              {searchQuery.trim() ? searchQuery : "Search (Ctrl+K)"}
            </span>
          </button>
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
            title={`${profileName} (Available)`}
            aria-label={`${profileName} profile and settings`}
          >
            {getInitials(profileName)}
            <span className={styles.statusDot} aria-hidden="true" />
          </button>
        </div>
      </header>

      {showSearchModal && (
        <div
          className={styles.searchOverlay}
          role="dialog"
          aria-modal="true"
          aria-label="Search meetings"
          onClick={() => setShowSearchModal(false)}
        >
          <div
            className={styles.searchDialog}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.searchDialogHeader}>
              <SearchIcon size={16} className={styles.searchDialogIcon} />
              <input
                ref={modalInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search meetings by topic, host, or ID..."
                className={styles.searchDialogInput}
                aria-label="Filter meetings"
              />
              {searchQuery && (
                <button
                  type="button"
                  className={styles.searchClearBtn}
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                >
                  <CloseIcon size={14} />
                </button>
              )}
              <button
                type="button"
                className={styles.searchEscBtn}
                onClick={() => setShowSearchModal(false)}
              >
                Esc
              </button>
            </div>

            <div className={styles.searchResults}>
              {searchResults.length === 0 ? (
                <div className={styles.searchEmpty}>
                  {searchQuery.trim()
                    ? `No meetings matching "${searchQuery.trim()}".`
                    : "No meetings available yet."}
                </div>
              ) : (
                searchResults.map((meeting) => (
                  <button
                    key={meeting.id || meeting.code}
                    type="button"
                    className={styles.searchResultItem}
                    onClick={() => {
                      setShowSearchModal(false);
                      onJoinOrStart?.(meeting.code);
                    }}
                  >
                    <div className={styles.searchResultInfo}>
                      <span className={styles.searchResultTitle}>
                        {meeting.title}
                      </span>
                      <span className={styles.searchResultMeta}>
                        {formatMeetingTime(meeting.scheduled_at ?? meeting.created_at)} · ID:{" "}
                        {formatMeetingCode(meeting.code)}
                      </span>
                    </div>
                    <span className={styles.searchResultAction}>
                      {meeting.status === "scheduled" ? "Start" : "Join"}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
