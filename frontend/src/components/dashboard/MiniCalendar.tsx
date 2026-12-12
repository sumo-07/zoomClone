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
const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

type PickerMode = "days" | "months" | "years";

interface MiniCalendarProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  markedDates?: Set<string>;
  compact?: boolean;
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
  compact = false,
}: MiniCalendarProps) {
  const [viewMonth, setViewMonth] = useState(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  );
  const [mode, setMode] = useState<PickerMode>("days");

  // Sync displayed month and reset to day view when selectedDate moves externally
  const selectedYear = selectedDate.getFullYear();
  const selectedMonthIndex = selectedDate.getMonth();
  useEffect(() => {
    setViewMonth(new Date(selectedYear, selectedMonthIndex, 1));
    setMode("days");
  }, [selectedYear, selectedMonthIndex]);

  const today = useMemo(() => new Date(), []);
  const cells = useMemo(() => buildMonthGrid(viewMonth), [viewMonth]);

  const viewYear = viewMonth.getFullYear();
  const decadeStart = Math.floor(viewYear / 10) * 10;
  const decadeEnd = decadeStart + 9;
  const yearsGrid = useMemo(
    () => Array.from({ length: 12 }, (_, i) => decadeStart - 1 + i),
    [decadeStart]
  );

  const monthName = viewMonth.toLocaleDateString([], {
    month: "long",
  });
  const monthLabel = `${monthName} ${viewYear}`;

  const shiftMonth = (deltaMonths: number) => {
    setViewMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + deltaMonths, 1)
    );
  };

  return (
    <div
      className={[styles.root, compact ? styles.compact : ""].filter(Boolean).join(" ")}
      role="region"
      aria-label="Mini calendar"
    >
      <div className={styles.navRow}>
        <div className={styles.navGroup}>
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shiftMonth(mode === "years" ? -120 : -12)}
            aria-label={mode === "years" ? "Previous decade" : "Previous year"}
            title={mode === "years" ? "Previous decade" : "Previous year"}
          >
            <ChevronsLeftIcon size={13} />
          </button>
          {mode === "days" && (
            <button
              type="button"
              className={styles.navBtn}
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              title="Previous month"
            >
              <ChevronLeftIcon size={13} />
            </button>
          )}
        </div>

        {mode === "days" && (
          <div className={styles.titleGroup}>
            <button
              type="button"
              className={styles.titleBtn}
              onClick={() => setMode("months")}
              aria-label={`Select month, currently ${monthName}`}
            >
              {monthName}
            </button>
            <button
              type="button"
              className={styles.titleBtn}
              onClick={() => setMode("years")}
              aria-label={`Select year, currently ${viewYear}`}
            >
              {viewYear}
            </button>
          </div>
        )}

        {mode === "months" && (
          <button
            type="button"
            className={styles.titleBtn}
            onClick={() => setMode("years")}
            aria-label={`Select year, currently ${viewYear}`}
          >
            {viewYear}
          </button>
        )}

        {mode === "years" && (
          <span className={styles.decadeTitle}>
            {decadeStart} – {decadeEnd}
          </span>
        )}

        <div className={styles.navGroup}>
          {mode === "days" && (
            <button
              type="button"
              className={styles.navBtn}
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              title="Next month"
            >
              <ChevronRightIcon size={13} />
            </button>
          )}
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shiftMonth(mode === "years" ? 120 : 12)}
            aria-label={mode === "years" ? "Next decade" : "Next year"}
            title={mode === "years" ? "Next decade" : "Next year"}
          >
            <ChevronsRightIcon size={13} />
          </button>
        </div>
      </div>

      {mode === "days" && (
        <>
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
        </>
      )}

      {mode === "months" && (
        <div
          className={styles.pickerGrid}
          role="grid"
          aria-label={`Months in ${viewYear}`}
        >
          {MONTH_SHORT_NAMES.map((label, monthIdx) => {
            const isSelected =
              viewYear === selectedYear && monthIdx === selectedMonthIndex;
            const isCurrent =
              viewYear === today.getFullYear() && monthIdx === today.getMonth();

            const cellClasses = [
              styles.pickerCell,
              isCurrent && !isSelected ? styles.pickerCellToday : "",
              isSelected ? styles.pickerCellSelected : "",
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <button
                key={label}
                type="button"
                className={cellClasses}
                onClick={() => {
                  setViewMonth(new Date(viewYear, monthIdx, 1));
                  setMode("days");
                }}
                aria-label={`${label} ${viewYear}`}
                aria-pressed={isSelected}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {mode === "years" && (
        <div
          className={styles.pickerGrid}
          role="grid"
          aria-label={`Years ${decadeStart} to ${decadeEnd}`}
        >
          {yearsGrid.map((year) => {
            const isOutside = year < decadeStart || year > decadeEnd;
            const isSelected = year === selectedYear;
            const isCurrent = year === today.getFullYear();

            const cellClasses = [
              styles.pickerCell,
              isOutside ? styles.pickerCellOutside : "",
              isCurrent && !isSelected ? styles.pickerCellToday : "",
              isSelected ? styles.pickerCellSelected : "",
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <button
                key={year}
                type="button"
                className={cellClasses}
                onClick={() => {
                  setViewMonth(new Date(year, viewMonth.getMonth(), 1));
                  setMode("months");
                }}
                aria-label={String(year)}
                aria-pressed={isSelected}
              >
                {year}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
