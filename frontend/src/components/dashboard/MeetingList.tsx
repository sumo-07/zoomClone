"use client";

import React, { useEffect, useState } from "react";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  MoreDotsIcon,
} from "@/components/Icons";
import {
  copyInviteLink,
  formatMeetingCode,
  formatMeetingTimeRange,
  formatTodayShort,
} from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./MeetingList.module.css";

export type MeetingListTab = "upcoming" | "recent";

interface MeetingListProps {
  activeTab: MeetingListTab;
  onTabChange: (tab: MeetingListTab) => void;
  upcomingMeetings: Meeting[];
  recentMeetings: Meeting[];
  isLoading?: boolean;
  searchQuery?: string;
  onJoinOrStart: (code: string) => void;
  onScheduleClick?: () => void;
}

export function MeetingList({
  activeTab,
  onTabChange,
  upcomingMeetings,
  recentMeetings,
  isLoading = false,
  searchQuery = "",
  onJoinOrStart,
  onScheduleClick,
}: MeetingListProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [todayLabel, setTodayLabel] = useState("Today");

  useEffect(() => {
    setTodayLabel(formatTodayShort(new Date()));
  }, []);

  const meetings = activeTab === "upcoming" ? upcomingMeetings : recentMeetings;

  const handleCopy = async (code: string) => {
    const ok = await copyInviteLink(code);
    if (ok) {
      setCopiedCode(code);
      setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2000);
    }
  };

  const emptyMessage = searchQuery.trim()
    ? `No ${activeTab} meetings matching "${searchQuery.trim()}".`
    : isLoading
      ? "Loading meetings..."
      : activeTab === "upcoming"
        ? "No upcoming meetings scheduled today."
        : "No recent meetings yet.";

  return (
    <section className={styles.card} aria-label="Meetings">
      <div className={styles.header}>
        <h2 className={styles.dateHeading}>{todayLabel}</h2>

        <div className={styles.segmented} role="tablist" aria-label="Meeting status">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "upcoming"}
            className={`${styles.segBtn} ${activeTab === "upcoming" ? styles.segBtnActive : ""}`}
            onClick={() => onTabChange("upcoming")}
          >
            Upcoming
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "recent"}
            className={`${styles.segBtn} ${activeTab === "recent" ? styles.segBtnActive : ""}`}
            onClick={() => onTabChange("recent")}
          >
            Recent
          </button>
        </div>
      </div>

      <div className={styles.subBar}>
        <div className={styles.subBarLeft}>
          <button
            type="button"
            className={styles.todayPill}
            onClick={() => onTabChange("upcoming")}
          >
            Today
          </button>
          <div className={styles.arrowGroup}>
            <button
              type="button"
              className={styles.arrowBtn}
              onClick={() => onTabChange("recent")}
              aria-label="Previous / Recent meetings"
              title="Recent meetings"
            >
              <ChevronLeftIcon size={14} />
            </button>
            <button
              type="button"
              className={styles.arrowBtnBlue}
              onClick={() => onTabChange("upcoming")}
              aria-label="Next / Upcoming meetings"
              title="Upcoming meetings"
            >
              <ChevronRightIcon size={14} />
            </button>
          </div>
        </div>

        <button
          type="button"
          className={styles.moreBtn}
          onClick={onScheduleClick}
          aria-label="Schedule a meeting"
          title="Schedule a meeting"
        >
          <MoreDotsIcon size={16} />
        </button>
      </div>

      <div className={styles.body}>
        {meetings.length === 0 ? (
          <div className={styles.emptyState}>{emptyMessage}</div>
        ) : (
          <div className={styles.list}>
            {meetings.map((meeting) => {
              const isCopied = copiedCode === meeting.code;
              const isActive = meeting.status === "active";
              const isEnded = meeting.status === "ended";
              const hostName = meeting.host_name?.trim() || "Alex Morgan";

              return (
                <article
                  key={meeting.id || meeting.code}
                  className={styles.meetingItem}
                >
                  <div className={styles.info}>
                    <div className={styles.titleRow}>
                      <span className={styles.title}>{meeting.title}</span>
                      {isActive && <span className={styles.liveBadge}>Live</span>}
                    </div>

                    <div className={styles.timeRow}>
                      <span>
                        {formatMeetingTimeRange(
                          meeting.scheduled_at ?? meeting.created_at,
                          meeting.duration_minutes
                        )}
                      </span>
                      <span className={styles.dot}>&middot;</span>
                      <span>Host: {hostName}</span>
                    </div>

                    <div className={styles.idRow}>
                      <span>Meeting ID:</span>
                      <span className={styles.meetingId}>
                        {formatMeetingCode(meeting.code)}
                      </span>
                    </div>
                  </div>

                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.copyBtn}
                      onClick={() => handleCopy(meeting.code)}
                      title="Copy Invite"
                    >
                      {isCopied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                      <span>{isCopied ? "Copied" : "Copy Invite"}</span>
                    </button>

                    {!isEnded ? (
                      <button
                        type="button"
                        className={styles.startBtn}
                        onClick={() => onJoinOrStart(meeting.code)}
                      >
                        {isActive ? "Join" : "Start"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.rejoinBtn}
                        onClick={() => onJoinOrStart(meeting.code)}
                      >
                        Join
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
