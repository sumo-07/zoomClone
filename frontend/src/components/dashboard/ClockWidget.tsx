"use client";

import React, { useEffect, useState } from "react";
import { formatClockDate, formatClockTime } from "@/lib/meeting";
import styles from "./ClockWidget.module.css";

export function ClockWidget() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className={styles.clock} aria-label="Current time and date">
      <div className={styles.time}>{now ? formatClockTime(now) : "--:--"}</div>
      <div className={styles.date}>{now ? formatClockDate(now) : "\u00A0"}</div>
    </section>
  );
}
