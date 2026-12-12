"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  MoreDotsIcon,
} from "@/components/Icons";
import { MiniCalendar } from "@/components/dashboard/MiniCalendar";
import {
  addDays,
  copyInviteLink,
  formatDateHeaderLabel,
  formatMeetingCode,
  formatMeetingTimeRange,
  getMeetingDate,
  isSameDay,
  toDateKey,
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
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [filterByDate, setFilterByDate] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!showCalendar) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(event.target as Node)
      ) {
        setShowCalendar(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowCalendar(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showCalendar]);

  const markedDates = useMemo(() => {
    const keys = new Set<string>();
    for (const m of [...upcomingMeetings, ...recentMeetings]) {
      const d = getMeetingDate(m);
      if (d) keys.add(toDateKey(d));
    }
    return keys;
  }, [upcomingMeetings, recentMeetings]);

  const tabMeetings =
    activeTab === "upcoming" ? upcomingMeetings : recentMeetings;

  const meetings = useMemo(() => {
    if (!filterByDate) return tabMeetings;
    return tabMeetings.filter((m) => {
      const d = getMeetingDate(m);
      return d ? isSameDay(d, selectedDate) : false;
    });
  }, [tabMeetings, filterByDate, selectedDate]);

  const dateLabel = mounted ? formatDateHeaderLabel(selectedDate) : "Today";
  const isTodaySelected = mounted && isSameDay(selectedDate, new Date());

  const handleSelectDate = (date: Date) => {
    setSelectedDate(date);
    setFilterByDate(true);
    setShowCalendar(false);
  };

  const handleTodayClick = () => {
    if (filterByDate && isTodaySelected) {
      setFilterByDate(false);
    } else {
      setSelectedDate(new Date());
      setFilterByDate(true);
    }
    setShowCalendar(false);
  };

  const handleStepDay = (delta: number) => {
    setSelectedDate((prev) => addDays(prev, delta));
    setFilterByDate(true);
  };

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
      : filterByDate
        ? `No ${activeTab} meetings on ${dateLabel}.`
        : activeTab === "upcoming"
          ? "No upcoming meetings scheduled."
          : "No recent meetings yet.";

  return (
    <section className={styles.card} aria-label="Meetings">
      <div className={styles.header}>
        <div className={styles.headerSpacer} aria-hidden="true" />

        <div className={styles.datePickerWrap} ref={pickerRef}>
          <button
            type="button"
            className={styles.dateTrigger}
            onClick={() => setShowCalendar((prev) => !prev)}
            aria-expanded={showCalendar}
            aria-haspopup="dialog"
          >
            <h2 className={styles.dateHeading}>{dateLabel}</h2>
            <ChevronDownIcon
              size={14}
              className={`${styles.dateChevron} ${showCalendar ? styles.dateChevronOpen : ""}`}
            />
          </button>

          {showCalendar && (
            <div
              className={styles.calendarPopover}
              role="dialog"
              aria-label="Choose date"
            >
              <MiniCalendar
                selectedDate={selectedDate}
                onSelectDate={handleSelectDate}
                markedDates={markedDates}
              />
            </div>
          )}
        </div>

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
            className={`${styles.todayPill} ${filterByDate && isTodaySelected ? styles.pillActive : ""}`}
            onClick={handleTodayClick}
            title={filterByDate && isTodaySelected ? "Show all meetings" : "Filter to today"}
          >
            Today
          </button>
          <div className={styles.arrowGroup}>
            <button
              type="button"
              className={styles.arrowBtn}
              onClick={() => handleStepDay(-1)}
              aria-label="Previous day"
              title="Previous day"
            >
              <ChevronLeftIcon size={14} />
            </button>
            <button
              type="button"
              className={styles.arrowBtnBlue}
              onClick={() => handleStepDay(1)}
              aria-label="Next day"
              title="Next day"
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
          <div className={styles.emptyState}>
            <p>{emptyMessage}</p>
            {filterByDate && tabMeetings.length > 0 && (
              <button
                type="button"
                className={styles.showAllLink}
                onClick={() => setFilterByDate(false)}
              >
                Show all {activeTab} meetings ({tabMeetings.length})
              </button>
            )}
          </div>
        ) : (
          <div className={styles.list}>
            {meetings.map((meeting) => {
              const isCopied = copiedCode === meeting.code;
              const isActive = meeting.status === "active";
              const isEnded = meeting.status === "ended";
              const hostName = meeting.host_name?.trim() || "Alex Morgan";
              const meetingDate = getMeetingDate(meeting);
              const isTodayMeeting =
                mounted && meetingDate ? isSameDay(meetingDate, new Date(nowMs)) : false;
              const isHighlighted = !isEnded && (isActive || isTodayMeeting);

              let urgentLabel: string | null = null;
              if (!isEnded && mounted) {
                if (isActive) {
                  urgentLabel = "Now";
                } else if (meetingDate) {
                  const startMs = meetingDate.getTime();
                  const endMs = startMs + (meeting.duration_minutes || 30) * 60_000;
                  if (nowMs >= startMs && nowMs <= endMs) {
                    urgentLabel = "Now";
                  } else {
                    const diffMins = Math.ceil((startMs - nowMs) / 60_000);
                    if (diffMins > 0 && diffMins <= 60) {
                      urgentLabel = `In ${diffMins} min`;
                    }
                  }
                }
              }

              return (
                <article
                  key={meeting.id || meeting.code}
                  className={`${styles.meetingItem} ${isHighlighted ? styles.meetingItemHighlight : ""}`}
                >
                  <div className={styles.info}>
                    <div className={styles.titleRow}>
                      <span className={styles.title}>{meeting.title}</span>
                      {urgentLabel && (
                        <span className={styles.urgentLabel}>{urgentLabel}</span>
                      )}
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
