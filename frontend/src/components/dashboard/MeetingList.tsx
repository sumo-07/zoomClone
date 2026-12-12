"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  MoreDotsIcon,
  RefreshIcon,
} from "@/components/Icons";
import { MiniCalendar } from "@/components/dashboard/MiniCalendar";
import {
  addDays,
  copyInviteLink,
  expandMeetingsForDateRange,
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
  onJoinOrStart: (code: string, occurrenceAt?: string | null) => void;
  onSelectMeeting: (meeting: Meeting) => void;
  onScheduleClick?: () => void;
  onRefresh?: () => Promise<void> | void;
}

export function MeetingList({
  activeTab,
  onTabChange,
  upcomingMeetings,
  recentMeetings,
  isLoading = false,
  searchQuery = "",
  onJoinOrStart,
  onSelectMeeting,
  onScheduleClick,
  onRefresh,
}: MeetingListProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [filterByDate, setFilterByDate] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [hostedByYouOnly, setHostedByYouOnly] = useState(false);
  const [withRecordingsOnly, setWithRecordingsOnly] = useState(false);
  const [withSummaryOnly, setWithSummaryOnly] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  const pickerRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!showCalendar && !showMoreMenu) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (showCalendar && pickerRef.current && !pickerRef.current.contains(target)) {
        setShowCalendar(false);
      }
      if (showMoreMenu && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setShowMoreMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowCalendar(false);
        setShowMoreMenu(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showCalendar, showMoreMenu]);

  const markedDates = useMemo(() => {
    const keys = new Set<string>();
    const monthStart = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), -6);
    const monthEnd = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 7);
    const expandedUpcoming = expandMeetingsForDateRange(upcomingMeetings, monthStart, monthEnd);
    for (const m of [...expandedUpcoming, ...recentMeetings]) {
      const d = getMeetingDate(m);
      if (d) keys.add(toDateKey(d));
    }
    return keys;
  }, [upcomingMeetings, recentMeetings, selectedDate]);

  const tabMeetings =
    activeTab === "upcoming" ? upcomingMeetings : recentMeetings;

  const meetings = useMemo(() => {
    const baseList =
      filterByDate && activeTab === "upcoming"
        ? expandMeetingsForDateRange(tabMeetings, selectedDate, selectedDate)
        : tabMeetings;

    return baseList.filter((m) => {
      if (filterByDate) {
        const d = getMeetingDate(m);
        if (!d || !isSameDay(d, selectedDate)) return false;
      }
      if (hostedByYouOnly) {
        const host = (m.host_name ?? "Alex Morgan").toLowerCase();
        if (!host.includes("alex")) return false;
      }
      if (withRecordingsOnly && m.status !== "ended") return false;
      if (withSummaryOnly && m.status !== "ended") return false;
      return true;
    });
  }, [
    activeTab,
    tabMeetings,
    filterByDate,
    selectedDate,
    hostedByYouOnly,
    withRecordingsOnly,
    withSummaryOnly,
  ]);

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
    <section className={styles.card} aria-label="Today's agenda">
      <div className={styles.header}>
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
              <span className={styles.popoverCaret} aria-hidden="true" />
              <MiniCalendar
                compact
                selectedDate={selectedDate}
                onSelectDate={handleSelectDate}
                markedDates={markedDates}
              />
            </div>
          )}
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
            <CalendarIcon size={13} />
            <span>Today</span>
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
              className={styles.arrowBtn}
              onClick={() => handleStepDay(1)}
              aria-label="Next day"
              title="Next day"
            >
              <ChevronRightIcon size={14} />
            </button>
          </div>
        </div>

        <div className={styles.moreWrap} ref={moreMenuRef}>
          <button
            type="button"
            className={`${styles.moreBtn} ${showMoreMenu ? styles.moreBtnActive : ""}`}
            onClick={() => setShowMoreMenu((prev) => !prev)}
            aria-expanded={showMoreMenu}
            aria-haspopup="menu"
            aria-label="More calendar actions"
            title="More calendar actions"
          >
            <MoreDotsIcon size={16} />
          </button>

          {showMoreMenu && (
            <div className={styles.moreMenu} role="menu" aria-label="More calendar actions">
              <div className={styles.moreSectionLabel}>View</div>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={activeTab === "upcoming"}
                className={styles.moreMenuItem}
                onClick={() => {
                  onTabChange("upcoming");
                  setShowMoreMenu(false);
                }}
              >
                <span>Upcoming</span>
                {activeTab === "upcoming" && <CheckIcon size={14} className={styles.menuCheck} />}
              </button>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={activeTab === "recent"}
                className={styles.moreMenuItem}
                onClick={() => {
                  onTabChange("recent");
                  setShowMoreMenu(false);
                }}
              >
                <span>Recent</span>
                {activeTab === "recent" && <CheckIcon size={14} className={styles.menuCheck} />}
              </button>

              <div className={styles.moreDivider} />
              <div className={styles.moreSectionLabel}>Filter</div>

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={hostedByYouOnly}
                className={styles.moreMenuItem}
                onClick={() => setHostedByYouOnly((prev) => !prev)}
              >
                <span>Hosted by you</span>
                {hostedByYouOnly && <CheckIcon size={14} className={styles.menuCheck} />}
              </button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={withRecordingsOnly}
                className={styles.moreMenuItem}
                onClick={() => setWithRecordingsOnly((prev) => !prev)}
              >
                <span>With cloud recordings</span>
                {withRecordingsOnly && <CheckIcon size={14} className={styles.menuCheck} />}
              </button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={withSummaryOnly}
                className={styles.moreMenuItem}
                onClick={() => setWithSummaryOnly((prev) => !prev)}
              >
                <span>With meeting summary</span>
                {withSummaryOnly && <CheckIcon size={14} className={styles.menuCheck} />}
              </button>

              <div className={styles.moreDivider} />

              <button
                type="button"
                role="menuitem"
                className={styles.moreMenuItem}
                onClick={() => {
                  setShowMoreMenu(false);
                  onRefresh?.();
                }}
              >
                <span className={styles.moreItemWithIcon}>
                  <RefreshIcon size={14} />
                  <span>Refresh</span>
                </span>
              </button>
              {onScheduleClick && (
                <button
                  type="button"
                  role="menuitem"
                  className={styles.moreMenuItem}
                  onClick={() => {
                    setShowMoreMenu(false);
                    onScheduleClick();
                  }}
                >
                  <span>Schedule a meeting</span>
                </button>
              )}
            </div>
          )}
        </div>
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
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectMeeting(meeting)}
                  onKeyDown={(event) => {
                    if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                      event.preventDefault();
                      onSelectMeeting(meeting);
                    }
                  }}
                >
                  <div className={styles.info}>
                    <div className={styles.titleRow}>
                      <span className={styles.title}>{meeting.title}</span>
                    </div>

                    {urgentLabel && (
                      <span className={styles.urgentLabel}>{urgentLabel}</span>
                    )}

                    <div className={styles.timeRow}>
                      <span>
                        {formatMeetingTimeRange(
                          meeting.scheduled_at ?? meeting.created_at,
                          meeting.duration_minutes
                        )}
                      </span>
                    </div>

                    <div className={styles.hostRow}>
                      <span>Host: {hostName}</span>
                      <span className={styles.dot}>&middot;</span>
                      <span className={styles.meetingId}>
                        ID: {formatMeetingCode(meeting.code)}
                      </span>
                    </div>

                    <div className={styles.actions}>
                      {!isEnded ? (
                        <button
                          type="button"
                          className={styles.startBtn}
                          onClick={(event) => {
                            event.stopPropagation();
                            onJoinOrStart(meeting.code, meeting.recurrence !== "never" ? meeting.scheduled_at : null);
                          }}
                        >
                          {isActive ? "Join" : "Start"}
                        </button>
                      ) : meeting.can_restart ? (
                        <button
                          type="button"
                          className={styles.rejoinBtn}
                          onClick={(event) => {
                            event.stopPropagation();
                            onJoinOrStart(meeting.code, meeting.recurrence !== "never" ? meeting.scheduled_at : null);
                          }}
                        >
                          Start
                        </button>
                      ) : (
                        <button type="button" className={styles.rejoinBtn} disabled title="This meeting ID has expired">
                          Expired
                        </button>
                      )}

                      <button
                        type="button"
                        className={styles.copyBtn}
                        onClick={(event) => {
                          event.stopPropagation();
                          void handleCopy(meeting.code);
                        }}
                        title="Copy Invite"
                      >
                        {isCopied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                        <span>{isCopied ? "Copied" : "Copy Invite"}</span>
                      </button>
                    </div>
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
