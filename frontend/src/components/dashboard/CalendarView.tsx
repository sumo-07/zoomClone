"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarIcon,
  CalendarLinkIcon,
  ChatIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  DescriptionLinesIcon,
  EditPencilIcon,
  FilterFunnelIcon,
  LinkPinIcon,
  MoreDotsIcon,
  NotesIcon,
  PaperclipIcon,
  ParticipantsIcon,
  PlusIcon,
  RefreshIcon,
  TrashIcon,
  VideoOnIcon,
  ViewDayIcon,
  ViewWeekIcon,
  ViewWorkWeekIcon,
} from "@/components/Icons";
import { MiniCalendar } from "@/components/dashboard/MiniCalendar";
import {
  addDays,
  buildInviteLink,
  copyInviteLink,
  formatMeetingCode,
  getInitials,
  getMeetingDate,
  isSameDay,
  toDateKey,
} from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./CalendarView.module.css";

type CalendarViewMode = "day" | "work" | "week";

interface CalendarViewProps {
  meetings: Meeting[];
  isLoading?: boolean;
  onRefresh: () => Promise<void> | void;
  onJoinOrStart: (code: string) => void;
  onScheduleClick: (initialDate?: Date) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

const VIEW_LABELS: Record<CalendarViewMode, string> = {
  day: "Day",
  work: "Work week",
  week: "Week",
};

const MINUTE_BUCKET_CLASSES: Record<number, string> = {
  0: styles.min0,
  5: styles.min5,
  10: styles.min10,
  15: styles.min15,
  20: styles.min20,
  25: styles.min25,
  30: styles.min30,
  35: styles.min35,
  40: styles.min40,
  45: styles.min45,
  50: styles.min50,
  55: styles.min55,
};

function formatHourLabel(hour: number): string {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

function getVisibleDays(anchorDate: Date, mode: CalendarViewMode): Date[] {
  if (mode === "day") {
    return [new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate())];
  }
  const dayOfWeek = anchorDate.getDay();
  const sunday = addDays(anchorDate, -dayOfWeek);
  if (mode === "week") {
    return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
  }
  const monday = addDays(sunday, 1);
  return Array.from({ length: 5 }, (_, i) => addDays(monday, i));
}

function formatToolbarTitle(anchorDate: Date, days: Date[], mode: CalendarViewMode): string {
  if (mode === "day") {
    return anchorDate.toLocaleDateString([], {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }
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

function getMinuteOffsetClass(minutes: number): string {
  const bucket = Math.min(55, Math.floor(minutes / 5) * 5);
  return MINUTE_BUCKET_CLASSES[bucket] ?? styles.min0;
}

function formatPopoverDateTime(meeting: Meeting): string {
  const start = getMeetingDate(meeting);
  if (!start) return "Instant Meeting";
  const datePart = start.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const end = new Date(start.getTime() + (meeting.duration_minutes || 30) * 60_000);
  const startStr = start.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const endStr = end.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `${datePart}, ${startStr} - ${endStr}`;
}

export function CalendarView({
  meetings,
  isLoading = false,
  onRefresh,
  onJoinOrStart,
  onScheduleClick,
}: CalendarViewProps) {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>("work");
  const [showAlexCalendar, setShowAlexCalendar] = useState(true);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [showJoinInfo, setShowJoinInfo] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  // Dropdown states
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [showViewMenu, setShowViewMenu] = useState(false);

  // Filter toggles
  const [hostedByYouOnly, setHostedByYouOnly] = useState(false);
  const [withRecordingsOnly, setWithRecordingsOnly] = useState(false);
  const [withSummaryOnly, setWithSummaryOnly] = useState(false);
  const [showInstantMeetings, setShowInstantMeetings] = useState(true);

  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const eightAmRowRef = useRef<HTMLDivElement>(null);
  const createMenuRef = useRef<HTMLDivElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const viewMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (eightAmRowRef.current && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = eightAmRowRef.current.offsetTop;
    }
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (showCreateMenu && createMenuRef.current && !createMenuRef.current.contains(target)) {
        setShowCreateMenu(false);
      }
      if (showFilterMenu && filterMenuRef.current && !filterMenuRef.current.contains(target)) {
        setShowFilterMenu(false);
      }
      if (showViewMenu && viewMenuRef.current && !viewMenuRef.current.contains(target)) {
        setShowViewMenu(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedMeeting(null);
        setShowCreateMenu(false);
        setShowFilterMenu(false);
        setShowViewMenu(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showCreateMenu, showFilterMenu, showViewMenu]);

  const visibleDays = useMemo(
    () => getVisibleDays(selectedDate, viewMode),
    [selectedDate, viewMode]
  );

  const filteredMeetings = useMemo(() => {
    if (!showAlexCalendar) return [];
    return meetings.filter((m) => {
      if (hostedByYouOnly) {
        const host = (m.host_name ?? "Alex Morgan").toLowerCase();
        if (!host.includes("alex")) return false;
      }
      if (withRecordingsOnly && m.status !== "ended") return false;
      if (withSummaryOnly && m.status !== "ended") return false;
      if (!showInstantMeetings && !m.scheduled_at) return false;
      return true;
    });
  }, [
    meetings,
    showAlexCalendar,
    hostedByYouOnly,
    withRecordingsOnly,
    withSummaryOnly,
    showInstantMeetings,
  ]);

  const markedDates = useMemo(() => {
    const keys = new Set<string>();
    for (const m of filteredMeetings) {
      const d = getMeetingDate(m);
      if (d) keys.add(toDateKey(d));
    }
    return keys;
  }, [filteredMeetings]);

  const eventsBySlot = useMemo(() => {
    const map = new Map<string, Meeting[]>();
    for (const m of filteredMeetings) {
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
  }, [filteredMeetings]);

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

  const handleStep = (delta: number) => {
    const stepDays = viewMode === "day" ? delta : delta * 7;
    setSelectedDate((prev) => addDays(prev, stepDays));
  };

  const handleSlotClick = (day: Date, hour: number) => {
    const slotDate = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      hour,
      0,
      0,
      0
    );
    onScheduleClick(slotDate);
  };

  const toolbarTitle = mounted ? formatToolbarTitle(selectedDate, visibleDays, viewMode) : "";
  const colsClass =
    viewMode === "day"
      ? styles.cols1
      : viewMode === "work"
        ? styles.cols5
        : styles.cols7;

  const currentHour = now.getHours();
  const currentMinuteClass = getMinuteOffsetClass(now.getMinutes());

  return (
    <div className={styles.wrapper}>
      {!isSidebarCollapsed && (
        <aside className={styles.sidebar} aria-label="Calendar sidebar">
          <div className={styles.connectRow}>
            <button type="button" className={styles.connectBtn}>
              <CalendarLinkIcon size={16} />
              <span>Connect calendar</span>
            </button>

            <div className={styles.connectActions}>
              <div className={styles.createMenuWrap} ref={createMenuRef}>
                <button
                  type="button"
                  className={styles.addBtn}
                  onClick={() => setShowCreateMenu((prev) => !prev)}
                  aria-expanded={showCreateMenu}
                  aria-haspopup="menu"
                  aria-label="Create event"
                  title="Create event"
                >
                  <PlusIcon size={16} />
                </button>

                {showCreateMenu && (
                  <div className={styles.dropdownMenu} role="menu" aria-label="Create options">
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.dropdownItem}
                      onClick={() => {
                        setShowCreateMenu(false);
                        onScheduleClick();
                      }}
                    >
                      <span>Create event</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.dropdownItem}
                      onClick={() => setShowCreateMenu(false)}
                    >
                      <span>Booking page</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.dropdownItem}
                      onClick={() => setShowCreateMenu(false)}
                    >
                      <span>One-off booking page</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.dropdownItem}
                      onClick={() => setShowCreateMenu(false)}
                    >
                      <span>Meeting poll</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                className={styles.collapseSidebarBtn}
                onClick={() => setIsSidebarCollapsed(true)}
                aria-label="Hide calendar panel"
                title="Hide calendar panel"
              >
                <ChevronsLeftIcon size={16} />
              </button>
            </div>
          </div>

          <div className={styles.miniCalCard}>
            <MiniCalendar
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              markedDates={markedDates}
            />
          </div>

          <div className={styles.calendarListSection}>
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
      )}

      <section className={styles.main} aria-label="Calendar grid">
        <div className={styles.toolbar}>
          <div className={styles.toolbarLeft}>
            {isSidebarCollapsed && (
              <button
                type="button"
                className={styles.iconToolBtn}
                onClick={() => setIsSidebarCollapsed(false)}
                aria-label="Show calendar panel"
                title="Show calendar panel"
              >
                <ChevronsRightIcon size={16} />
              </button>
            )}

            <button
              type="button"
              className={styles.todayBtn}
              onClick={() => setSelectedDate(new Date())}
            >
              <CalendarIcon size={14} />
              <span>Today</span>
            </button>

            <div className={styles.navArrows}>
              <button
                type="button"
                className={styles.navArrowBtn}
                onClick={() => handleStep(-1)}
                aria-label={viewMode === "day" ? "Previous day" : "Previous week"}
                title={viewMode === "day" ? "Previous day" : "Previous week"}
              >
                <ChevronLeftIcon size={16} />
              </button>
              <button
                type="button"
                className={styles.navArrowBtn}
                onClick={() => handleStep(1)}
                aria-label={viewMode === "day" ? "Next day" : "Next week"}
                title={viewMode === "day" ? "Next day" : "Next week"}
              >
                <ChevronRightIcon size={16} />
              </button>
            </div>

            <h1 className={styles.weekTitle}>{toolbarTitle}</h1>
          </div>

          <div className={styles.toolbarRight}>
            <button
              type="button"
              className={styles.iconToolBtn}
              onClick={handleRefresh}
              aria-label="Refresh meetings"
              title="Refresh meetings"
            >
              <RefreshIcon
                size={15}
                className={isRefreshing || isLoading ? styles.spinning : ""}
              />
            </button>

            <div className={styles.menuAnchor} ref={filterMenuRef}>
              <button
                type="button"
                className={`${styles.iconToolBtn} ${showFilterMenu ? styles.iconToolBtnActive : ""}`}
                onClick={() => setShowFilterMenu((prev) => !prev)}
                aria-expanded={showFilterMenu}
                aria-haspopup="menu"
                aria-label="Filter calendar"
                title="Filter calendar"
              >
                <FilterFunnelIcon size={16} />
              </button>

              {showFilterMenu && (
                <div className={styles.filterPopover} role="menu" aria-label="Filter calendar">
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={hostedByYouOnly}
                    className={styles.dropdownItem}
                    onClick={() => setHostedByYouOnly((p) => !p)}
                  >
                    <span>Hosted by you</span>
                    {hostedByYouOnly && <CheckIcon size={14} className={styles.menuCheck} />}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={withRecordingsOnly}
                    className={styles.dropdownItem}
                    onClick={() => setWithRecordingsOnly((p) => !p)}
                  >
                    <span>With cloud recordings</span>
                    {withRecordingsOnly && <CheckIcon size={14} className={styles.menuCheck} />}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={withSummaryOnly}
                    className={styles.dropdownItem}
                    onClick={() => setWithSummaryOnly((p) => !p)}
                  >
                    <span>With meeting summary</span>
                    {withSummaryOnly && <CheckIcon size={14} className={styles.menuCheck} />}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showInstantMeetings}
                    className={styles.dropdownItem}
                    onClick={() => setShowInstantMeetings((p) => !p)}
                  >
                    <span>Show instant meetings</span>
                    {showInstantMeetings && <CheckIcon size={14} className={styles.menuCheck} />}
                  </button>
                </div>
              )}
            </div>

            <div className={styles.menuAnchor} ref={viewMenuRef}>
              <button
                type="button"
                className={`${styles.viewDropdownTrigger} ${showViewMenu ? styles.viewDropdownTriggerActive : ""}`}
                onClick={() => setShowViewMenu((prev) => !prev)}
                aria-expanded={showViewMenu}
                aria-haspopup="menu"
              >
                <span>{VIEW_LABELS[viewMode]}</span>
                <ChevronDownIcon size={13} />
              </button>

              {showViewMenu && (
                <div className={styles.viewPopover} role="menu" aria-label="Change view">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewMode === "day"}
                    className={styles.dropdownItem}
                    onClick={() => {
                      setViewMode("day");
                      setShowViewMenu(false);
                    }}
                  >
                    <span className={styles.viewItemLabel}>
                      <ViewDayIcon size={15} />
                      <span>Day</span>
                    </span>
                    {viewMode === "day" && <CheckIcon size={14} className={styles.menuCheck} />}
                  </button>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewMode === "work"}
                    className={styles.dropdownItem}
                    onClick={() => {
                      setViewMode("work");
                      setShowViewMenu(false);
                    }}
                  >
                    <span className={styles.viewItemLabel}>
                      <ViewWorkWeekIcon size={15} />
                      <span>Work week</span>
                    </span>
                    {viewMode === "work" && <CheckIcon size={14} className={styles.menuCheck} />}
                  </button>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewMode === "week"}
                    className={styles.dropdownItem}
                    onClick={() => {
                      setViewMode("week");
                      setShowViewMenu(false);
                    }}
                  >
                    <span className={styles.viewItemLabel}>
                      <ViewWeekIcon size={15} />
                      <span>Week</span>
                    </span>
                    {viewMode === "week" && <CheckIcon size={14} className={styles.menuCheck} />}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className={styles.gridScrollX}>
          <div className={styles.gridInner}>
            <div className={`${styles.dayHeaderRow} ${colsClass}`}>
              <div className={styles.timeGutterHeader} aria-hidden="true" />
              {visibleDays.map((day) => {
                const isToday = mounted && isSameDay(day, now);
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
                  className={`${styles.hourRow} ${colsClass}`}
                >
                  <div className={styles.timeGutter}>
                    <span className={styles.timeLabel}>
                      {formatHourLabel(hour)}
                    </span>
                  </div>

                  {visibleDays.map((day) => {
                    const dayKey = toDateKey(day);
                    const isToday = mounted && isSameDay(day, now);
                    const showCurrentTimeLine = isToday && hour === currentHour;
                    const slotEvents = eventsBySlot.get(`${dayKey}|${hour}`) ?? [];

                    return (
                      <div
                        key={`${dayKey}-${hour}`}
                        className={`${styles.hourCell} ${isToday ? styles.todayCol : ""}`}
                        onClick={() => handleSlotClick(day, hour)}
                      >
                        {showCurrentTimeLine && (
                          <div
                            className={`${styles.nowLine} ${currentMinuteClass}`}
                            aria-hidden="true"
                          >
                            <span className={styles.nowDot} />
                          </div>
                        )}

                        {slotEvents.map((meeting) => {
                          const isEnded = meeting.status === "ended";
                          const startDate = getMeetingDate(meeting);
                          const minuteClass = startDate
                            ? getMinuteOffsetClass(startDate.getMinutes())
                            : styles.min0;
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
                              className={`${styles.eventBlock} ${getDurationClass(meeting.duration_minutes)} ${minuteClass} ${isEnded ? styles.eventEnded : styles.eventUpcoming}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowJoinInfo(false);
                                setSelectedMeeting(meeting);
                              }}
                              title={`${meeting.title} (${timeStr})`}
                            >
                              <span className={styles.eventTitle}>
                                {meeting.title}
                              </span>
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
            <div className={styles.detailTopBar}>
              <button
                type="button"
                className={styles.detailTopIconBtn}
                onClick={() => {
                  setSelectedMeeting(null);
                  onScheduleClick();
                }}
                aria-label="Edit meeting"
                title="Edit"
              >
                <EditPencilIcon size={16} />
              </button>
              <button
                type="button"
                className={styles.detailTopIconBtn}
                onClick={() => setSelectedMeeting(null)}
                aria-label="Delete meeting"
                title="Delete"
              >
                <TrashIcon size={16} />
              </button>
              <button
                type="button"
                className={styles.detailTopIconBtn}
                aria-label="More options"
                title="More"
              >
                <MoreDotsIcon size={16} />
              </button>
              <span className={styles.detailTopDivider} aria-hidden="true" />
              <button
                type="button"
                className={styles.detailTopIconBtn}
                onClick={() => setSelectedMeeting(null)}
                aria-label="Close meeting details"
                title="Close"
              >
                <CloseIcon size={17} />
              </button>
            </div>

            <div className={styles.detailBody}>
              <h2 id="event-detail-title" className={styles.detailTitle}>
                {selectedMeeting.title}
              </h2>

              <div className={styles.detailRow}>
                <ClockIcon size={16} className={styles.detailIcon} />
                <span>{formatPopoverDateTime(selectedMeeting)}</span>
              </div>

              <div className={styles.detailRow}>
                <VideoOnIcon size={16} className={styles.detailIcon} />
                <div className={styles.detailActionCol}>
                  <div className={styles.detailPrimaryBtns}>
                    <button
                      type="button"
                      className={styles.detailStartBtn}
                      onClick={() => {
                        const code = selectedMeeting.code;
                        setSelectedMeeting(null);
                        onJoinOrStart(code);
                      }}
                    >
                      <VideoOnIcon size={15} />
                      <span>Start</span>
                    </button>
                    <button
                      type="button"
                      className={styles.detailChatBtn}
                      onClick={() => setSelectedMeeting(null)}
                    >
                      <ChatIcon size={15} />
                      <span>Chat</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    className={styles.viewJoinInfoBtn}
                    onClick={() => setShowJoinInfo((prev) => !prev)}
                  >
                    <span>{showJoinInfo ? "Hide join info" : "View join info"}</span>
                  </button>

                  {showJoinInfo && (
                    <div className={styles.joinInfoBox}>
                      <div>
                        <strong>Meeting ID:</strong>{" "}
                        {formatMeetingCode(selectedMeeting.code)}
                      </div>
                      <div>
                        <strong>Host:</strong>{" "}
                        {selectedMeeting.host_name?.trim() || "Alex Morgan"}
                      </div>
                      <div>
                        <strong>Status:</strong> {selectedMeeting.status}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className={styles.detailDivider} />

              <div className={styles.detailLinkRow}>
                <LinkPinIcon size={16} className={styles.detailIcon} />
                <button
                  type="button"
                  className={styles.joinUrlBtn}
                  onClick={() => handleCopyInvite(selectedMeeting.code)}
                  title="Copy join link"
                >
                  <span className={styles.joinUrlText}>
                    {copiedCode === selectedMeeting.code
                      ? "Copied join URL to clipboard"
                      : buildInviteLink(selectedMeeting.code)}
                  </span>
                  {copiedCode === selectedMeeting.code ? (
                    <CheckIcon size={14} />
                  ) : (
                    <CopyIcon size={14} />
                  )}
                </button>
              </div>

              <div className={styles.detailDivider} />

              <div className={styles.inviteesSection}>
                <div className={styles.detailRow}>
                  <ParticipantsIcon size={16} className={styles.detailIcon} />
                  <span className={styles.inviteesHeading}>Invitees</span>
                </div>
                <div className={styles.inviteeRow}>
                  <span className={styles.inviteeAvatar} aria-hidden="true">
                    {getInitials(selectedMeeting.host_name || "Alex Morgan")}
                  </span>
                  <span className={styles.inviteeName}>
                    {selectedMeeting.host_name?.trim() || "Alex Morgan"} (Host)
                  </span>
                </div>
              </div>

              <div className={styles.detailDivider} />

              <button type="button" className={styles.detailLinkAction}>
                <PaperclipIcon size={16} className={styles.detailIcon} />
                <span>Add attachments</span>
              </button>

              <div className={styles.detailDivider} />

              <button type="button" className={styles.detailLinkAction}>
                <NotesIcon size={16} className={styles.detailIcon} />
                <span>Create agenda</span>
              </button>

              <div className={styles.detailDivider} />

              <div className={styles.detailRowMuted}>
                <DescriptionLinesIcon size={16} className={styles.detailIcon} />
                <span>Description</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
