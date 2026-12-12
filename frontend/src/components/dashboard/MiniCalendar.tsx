"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from "@/components/Icons";
import { isSameDay, toDateKey } from "@/lib/meeting";
import styles from "./MiniCalendar.module.css";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

interface MiniCalendarProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  markedDates?: Set<string>;
}

interface CalendarCell {
  date: Date;
  key: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(viewMonth: Date): CalendarCell[] {
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const startOffset = firstOfMonth.getDay(); // 0 = Sun
  const gridStart = new Date(year, month, 1 - startOffset);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    cells.push({
      date,
      key: toDateKey(date),
      dayNumber: date.getDate(),
      inCurrentMonth: date.getMonth() === month,
    });
  }
  return cells;
}

export function MiniCalendar({
  selectedDate,
  onSelectDate,
  markedDates,
}: MiniCalendarProps) {
  const [viewMonth, setViewMonth] = useState(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  );

  // Sync displayed month when selectedDate moves to another month/year
  const selectedYear = selectedDate.getFullYear();
  const selectedMonthIndex = selectedDate.getMonth();
  useEffect(() => {
    setViewMonth(new Date(selectedYear, selectedMonthIndex, 1));
  }, [selectedYear, selectedMonthIndex]);

  const today = useMemo(() => new Date(), []);
  const cells = useMemo(() => buildMonthGrid(viewMonth), [viewMonth]);

  const monthLabel = viewMonth.toLocaleDateString([], {
    month: "long",
    year: "numeric",
  });

  const shiftMonth = (deltaMonths: number) => {
    setViewMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + deltaMonths, 1)
    );
  };

  return (
    <div className={styles.root} role="region" aria-label="Mini calendar">
      <div className={styles.navRow}>
        <div className={styles.navGroup}>
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shiftMonth(-12)}
            aria-label="Previous year"
            title="Previous year"
          >
            <ChevronsLeftIcon size={13} />
          </button>
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            title="Previous month"
          >
            <ChevronLeftIcon size={13} />
          </button>
        </div>

        <span className={styles.monthTitle}>{monthLabel}</span>

        <div className={styles.navGroup}>
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            title="Next month"
          >
            <ChevronRightIcon size={13} />
          </button>
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shiftMonth(12)}
            aria-label="Next year"
            title="Next year"
          >
            <ChevronsRightIcon size={13} />
          </button>
        </div>
      </div>

      <div className={styles.weekdayRow} aria-hidden="true">
        {WEEKDAYS.map((day, idx) => (
          <span key={`${day}-${idx}`} className={styles.weekdayCell}>
            {day}
          </span>
        ))}
      </div>

      <div className={styles.grid} role="grid" aria-label={monthLabel}>
        {cells.map((cell) => {
          const isSelected = isSameDay(cell.date, selectedDate);
          const isToday = isSameDay(cell.date, today);
          const hasMeeting = markedDates?.has(cell.key) ?? false;

          const btnClasses = [
            styles.dayBtn,
            !cell.inCurrentMonth ? styles.outsideMonth : "",
            isToday && !isSelected ? styles.todayCell : "",
            isSelected ? styles.selectedCell : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <button
              key={cell.key}
              type="button"
              className={btnClasses}
              onClick={() => onSelectDate(cell.date)}
              aria-label={cell.date.toLocaleDateString([], {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
              aria-pressed={isSelected}
            >
              <span className={styles.dayNum}>{cell.dayNumber}</span>
              {hasMeeting && (
                <span
                  className={`${styles.dot} ${isSelected ? styles.dotSelected : ""}`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
