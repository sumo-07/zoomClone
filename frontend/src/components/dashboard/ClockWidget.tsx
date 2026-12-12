"use client";

import React, { useEffect, useState } from "react";
import {
  formatClockDate,
  formatClockTime,
  formatMeetingCode,
  formatMeetingTime,
} from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./ClockWidget.module.css";

interface ClockWidgetProps {
  nextMeeting?: Meeting | null;
  onStartMeeting?: (code: string) => void;
}

export function ClockWidget({ nextMeeting, onStartMeeting }: ClockWidgetProps) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className={styles.card} aria-label="Current time and next meeting">
      <div className={styles.banner}>
        <div className={styles.time}>{now ? formatClockTime(now) : "--:--"}</div>
        <div className={styles.date}>{now ? formatClockDate(now) : "Loading date..."}</div>
      </div>

      <div className={styles.footer}>
        {nextMeeting ? (
          <>
            <div>
              <div className={styles.nextLabel}>Up Next</div>
              <div className={styles.nextTitle}>{nextMeeting.title}</div>
              <div className={styles.nextMeta}>
                {formatMeetingTime(nextMeeting.scheduled_at)} &middot; ID{" "}
                {formatMeetingCode(nextMeeting.code)}
              </div>
            </div>
            {onStartMeeting && (
              <button
                type="button"
                className="btn btnPrimary"
                onClick={() => onStartMeeting(nextMeeting.code)}
              >
                Start
              </button>
            )}
          </>
        ) : (
          <div className={styles.emptyText}>No upcoming meetings scheduled</div>
        )}
      </div>
    </section>
  );
}
