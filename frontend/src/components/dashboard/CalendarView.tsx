"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  PlusIcon,
  RefreshIcon,
} from "@/components/Icons";
import { MiniCalendar } from "@/components/dashboard/MiniCalendar";
import {
  addDays,
  copyInviteLink,
  formatDuration,
  formatMeetingCode,
  formatMeetingTimeRange,
  getMeetingDate,
  isSameDay,
  toDateKey,
} from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./CalendarView.module.css";

type WeekMode = "work" | "full";

interface CalendarViewProps {
  meetings: Meeting[];
  isLoading?: boolean;
  onRefresh: () => Promise<void> | void;
  onJoinOrStart: (code: string) => void;
  onScheduleClick: () => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function formatHourLabel(hour: number): string {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

function getWeekDays(anchorDate: Date, mode: WeekMode): Date[] {
  const dayOfWeek = anchorDate.getDay(); // 0 = Sun
  const sunday = addDays(anchorDate, -dayOfWeek);
  if (mode === "full") {
    return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
  }
  // Work week: Monday (1) through Friday (5)
  const monday = addDays(sunday, 1);
  return Array.from({ length: 5 }, (_, i) => addDays(monday, i));
}

function formatWeekTitle(days: Date[]): string {
  if (days.length === 0) return "";
  const first = days[0];
  const last = days[days.length - 1];
  const firstMonth = first.toLocaleDateString([], { month: "long" });
  const lastMonth = last.toLocaleDateString([], { month: "long" });
  if (first.getFullYear() !== last.getFullYear()) {
    return `${first.toLocaleDateString([], { month: "short", year: "numeric" })} – ${last.toLocaleDateString([], { month: "short", year: "numeric" })}`;
  }
  if (firstMonth !== lastMonth) {
    return `${first.toLocaleDateString([], { month: "short" })} – ${lastMonth} ${last.getFullYear()}`;
  }
  return `${firstMonth} ${first.getFullYear()}`;
}

function getDurationClass(minutes?: number): string {
  const dur = minutes ?? 30;
  if (dur >= 90) return styles.eventSpan90;
  if (dur >= 55) return styles.eventSpan60;
  return styles.eventSpan30;
}

export function CalendarView({
  meetings,
  isLoading = false,
  onRefresh,
  onJoinOrStart,
  onScheduleClick,
}: CalendarViewProps) {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [weekMode, setWeekMode] = useState<WeekMode>("work");
  const [showAlexCalendar, setShowAlexCalendar] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const eightAmRowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Scroll to 8 AM on initial mount so business hours are immediately visible
  useEffect(() => {
    if (eightAmRowRef.current && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = eightAmRowRef.current.offsetTop;
    }
  }, []);

  useEffect(() => {
    if (!selectedMeeting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedMeeting(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedMeeting]);

  const today = useMemo(() => new Date(), []);

  const visibleDays = useMemo(
    () => getWeekDays(selectedDate, weekMode),
    [selectedDate, weekMode]
  );

  const markedDates = useMemo(() => {
    const keys = new Set<string>();
    if (!showAlexCalendar) return keys;
    for (const m of meetings) {
      const d = getMeetingDate(m);
      if (d) keys.add(toDateKey(d));
    }
    return keys;
  }, [meetings, showAlexCalendar]);

  // Index meetings by `${YYYY-MM-DD}|${hour}`
  const eventsBySlot = useMemo(() => {
    const map = new Map<string, Meeting[]>();
    if (!showAlexCalendar) return map;
    for (const m of meetings) {
      const d = getMeetingDate(m);
      if (!d) continue;
      const key = `${toDateKey(d)}|${d.getHours()}`;
      const existing = map.get(key);
      if (existing) {
        existing.push(m);
      } else {
        map.set(key, [m]);
      }
    }
    return map;
  }, [meetings, showAlexCalendar]);

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCopyInvite = async (code: string) => {
    const ok = await copyInviteLink(code);
    if (ok) {
      setCopiedCode(code);
      setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2000);
    }
  };

  const weekTitle = mounted ? formatWeekTitle(visibleDays) : "";
  const isWorkWeek = weekMode === "work";

  return (
    <div className={styles.wrapper}>
      <aside className={styles.sidebar} aria-label="Calendar sidebar">
        <div className={styles.connectRow}>
          <span className={styles.connectLabel}>Connect calendar</span>
          <button
            type="button"
            className={styles.addBtn}
            onClick={onScheduleClick}
            aria-label="Schedule a meeting"
            title="Schedule a meeting"
          >
            <PlusIcon size={15} />
          </button>
        </div>

        <div className={styles.miniCalCard}>
          <MiniCalendar
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            markedDates={markedDates}
          />
        </div>

        <div className={styles.calendarListSection}>
          <div className={styles.calendarListHeading}>My calendars</div>
          <label className={styles.calendarToggleRow}>
            <input
              type="checkbox"
              className={styles.calendarCheckbox}
              checked={showAlexCalendar}
              onChange={(e) => setShowAlexCalendar(e.target.checked)}
            />
            <span className={styles.avatarBadge} aria-hidden="true">
              AM
            </span>
            <span className={styles.calendarOwnerName}>Alex Morgan</span>
          </label>
        </div>
      </aside>

      <section className={styles.main} aria-label="Weekly calendar">
        <div className={styles.toolbar}>
          <div className={styles.toolbarLeft}>
            <button
              type="button"
              className={styles.todayBtn}
              onClick={() => setSelectedDate(new Date())}
            >
              Today
            </button>

            <div className={styles.navArrows}>
              <button
                type="button"
                className={styles.navArrowBtn}
                onClick={() => setSelectedDate((prev) => addDays(prev, -7))}
                aria-label="Previous week"
                title="Previous week"
              >
                <ChevronLeftIcon size={16} />
              </button>
              <button
                type="button"
                className={styles.navArrowBtn}
                onClick={() => setSelectedDate((prev) => addDays(prev, 7))}
                aria-label="Next week"
                title="Next week"
              >
                <ChevronRightIcon size={16} />
              </button>
            </div>

            <h1 className={styles.weekTitle}>{weekTitle}</h1>
          </div>

          <div className={styles.toolbarRight}>
            <button
              type="button"
              className={styles.refreshBtn}
              onClick={handleRefresh}
              aria-label="Refresh meetings"
              title="Refresh meetings"
            >
              <RefreshIcon
                size={15}
                className={isRefreshing || isLoading ? styles.spinning : ""}
              />
            </button>

            <div className={styles.viewToggle} role="tablist" aria-label="Calendar view">
              <button
                type="button"
                role="tab"
                aria-selected={isWorkWeek}
                className={`${styles.viewBtn} ${isWorkWeek ? styles.viewBtnActive : ""}`}
                onClick={() => setWeekMode("work")}
              >
                Work week
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!isWorkWeek}
                className={`${styles.viewBtn} ${!isWorkWeek ? styles.viewBtnActive : ""}`}
                onClick={() => setWeekMode("full")}
              >
                Full week
              </button>
            </div>
          </div>
        </div>

        <div className={styles.gridScrollX}>
          <div className={styles.gridInner}>
            <div
              className={`${styles.dayHeaderRow} ${isWorkWeek ? styles.cols5 : styles.cols7}`}
            >
              <div className={styles.timeGutterHeader} aria-hidden="true" />
              {visibleDays.map((day) => {
                const isToday = mounted && isSameDay(day, today);
                const weekdayStr = day.toLocaleDateString([], { weekday: "short" });
                const dayNum = day.getDate();

                return (
                  <button
                    key={toDateKey(day)}
                    type="button"
                    className={`${styles.dayHeaderCell} ${isToday ? styles.dayHeaderToday : ""}`}
                    onClick={() => setSelectedDate(day)}
                  >
                    <span className={styles.dayHeaderWeekday}>{weekdayStr}</span>
                    <span
                      className={`${styles.dayHeaderNum} ${isToday ? styles.dayHeaderNumToday : ""}`}
                    >
                      {dayNum}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className={styles.scrollBody} ref={scrollBodyRef}>
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  ref={hour === 8 ? eightAmRowRef : undefined}
                  className={`${styles.hourRow} ${isWorkWeek ? styles.cols5 : styles.cols7}`}
                >
                  <div className={styles.timeGutter}>
                    <span className={styles.timeLabel}>
                      {formatHourLabel(hour)}
                    </span>
                  </div>

                  {visibleDays.map((day) => {
                    const dayKey = toDateKey(day);
                    const isToday = mounted && isSameDay(day, today);
                    const slotEvents = eventsBySlot.get(`${dayKey}|${hour}`) ?? [];

                    return (
                      <div
                        key={`${dayKey}-${hour}`}
                        className={`${styles.hourCell} ${isToday ? styles.todayCol : ""}`}
                      >
                        {slotEvents.map((meeting) => {
                          const isEnded = meeting.status === "ended";
                          const isLive = meeting.status === "active";
                          const startDate = getMeetingDate(meeting);
                          const timeStr = startDate
                            ? startDate.toLocaleTimeString([], {
                                hour: "numeric",
                                minute: "2-digit",
                              })
                            : "";

                          return (
                            <button
                              key={meeting.id || meeting.code}
                              type="button"
                              className={`${styles.eventBlock} ${getDurationClass(meeting.duration_minutes)} ${isEnded ? styles.eventEnded : styles.eventUpcoming}`}
                              onClick={() => setSelectedMeeting(meeting)}
                              title={`${meeting.title} (${timeStr})`}
                            >
                              <div className={styles.eventTitleRow}>
                                <span className={styles.eventTitle}>
                                  {meeting.title}
                                </span>
                                {isLive && (
                                  <span className={styles.eventLiveDot} aria-label="Live" />
                                )}
                              </div>
                              <span className={styles.eventTime}>{timeStr}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {selectedMeeting && (
        <div
          className="modalBackdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-detail-title"
          onClick={() => setSelectedMeeting(null)}
        >
          <div
            className={styles.detailCard}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.detailHeader}>
              <div className={styles.detailTitleWrap}>
                <h2 id="event-detail-title" className={styles.detailTitle}>
                  {selectedMeeting.title}
                </h2>
                <span
                  className={`${styles.detailBadge} ${
                    selectedMeeting.status === "active"
                      ? styles.badgeLive
                      : selectedMeeting.status === "ended"
                        ? styles.badgeEnded
                        : styles.badgeScheduled
                  }`}
                >
                  {selectedMeeting.status === "active"
                    ? "Live"
                    : selectedMeeting.status === "ended"
                      ? "Ended"
                      : "Scheduled"}
                </span>
              </div>

              <button
                type="button"
                className="modalCloseBtn"
                onClick={() => setSelectedMeeting(null)}
                aria-label="Close meeting details"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className={styles.detailBody}>
              <div className={styles.detailRow}>
                <ClockIcon size={15} className={styles.detailIcon} />
                <span>
                  {formatMeetingTimeRange(
                    selectedMeeting.scheduled_at ?? selectedMeeting.created_at,
                    selectedMeeting.duration_minutes
                  )}{" "}
                  ({formatDuration(selectedMeeting.duration_minutes)})
                </span>
              </div>

              <div className={styles.detailMeta}>
                <span>
                  Host: {selectedMeeting.host_name?.trim() || "Alex Morgan"}
                </span>
                <span className={styles.detailId}>
                  Meeting ID: {formatMeetingCode(selectedMeeting.code)}
                </span>
              </div>
            </div>

            <div className={styles.detailFooter}>
              <button
                type="button"
                className="btn btnSecondary"
                onClick={() => handleCopyInvite(selectedMeeting.code)}
              >
                {copiedCode === selectedMeeting.code ? (
                  <CheckIcon size={14} />
                ) : (
                  <CopyIcon size={14} />
                )}
                <span>
                  {copiedCode === selectedMeeting.code
                    ? "Copied"
                    : "Copy Invite"}
                </span>
              </button>

              <button
                type="button"
                className="btn btnPrimary"
                onClick={() => {
                  const code = selectedMeeting.code;
                  setSelectedMeeting(null);
                  onJoinOrStart(code);
                }}
              >
                {selectedMeeting.status === "scheduled" ? "Start" : "Join"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
