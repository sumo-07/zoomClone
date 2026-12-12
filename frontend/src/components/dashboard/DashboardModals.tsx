"use client";

import React, { useState } from "react";
import { CloseIcon } from "@/components/Icons";
import { createMeeting } from "@/lib/api";
import { parseMeetingCodeFromInput } from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./DashboardModals.module.css";

interface JoinModalProps {
  onClose: () => void;
  onJoin: (code: string, name: string) => void;
}

export function JoinMeetingModal({ onClose, onJoin }: JoinModalProps) {
  const [input, setInput] = useState("");
  const [name, setName] = useState("Alex Morgan");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = parseMeetingCodeFromInput(input);
    if (!code) {
      setError("Enter a valid Meeting ID (e.g. 842 193 0441) or invite link.");
      return;
    }
    const cleanName = name.trim() || "Guest";
    onJoin(code, cleanName);
  };

  return (
    <div className="modalBackdrop" role="dialog" aria-modal="true" aria-labelledby="join-modal-title">
      <form className="modalDialog" onSubmit={handleSubmit}>
        <div className="modalHeader">
          <h2 id="join-modal-title" className="modalTitle">Join Meeting</h2>
          <button type="button" className="modalCloseBtn" onClick={onClose} aria-label="Close">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="modalBody">
          <div className="formGroup">
            <label htmlFor="join-code-input" className="formLabel">
              Meeting ID or Personal Link
            </label>
            <input
              id="join-code-input"
              type="text"
              className="formInput"
              placeholder="e.g. 842 193 0441 or invite URL"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setError(null);
              }}
              autoFocus
            />
          </div>

          <div className="formGroup">
            <label htmlFor="join-name-input" className="formLabel">
              Your Name
            </label>
            <input
              id="join-name-input"
              type="text"
              className="formInput"
              placeholder="Enter your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {error && <div className="formError">{error}</div>}
        </div>

        <div className="modalFooter">
          <button type="button" className="btn btnSecondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btnPrimary">
            Join
          </button>
        </div>
      </form>
    </div>
  );
}

interface ScheduleModalProps {
  onClose: () => void;
  onScheduled: (meeting: Meeting) => void;
  initialDate?: Date | null;
}

export function ScheduleMeetingModal({
  onClose,
  onScheduled,
  initialDate,
}: ScheduleModalProps) {
  const defaultDate = () => {
    const d = initialDate
      ? new Date(initialDate)
      : new Date(Date.now() + 60 * 60 * 1000);
    if (!initialDate) {
      d.setMinutes(0, 0, 0);
    }
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const [title, setTitle] = useState("Team Sync");
  const [hostName, setHostName] = useState("Alex Morgan");
  const [scheduledAt, setScheduledAt] = useState(defaultDate);
  const [duration, setDuration] = useState(30);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please enter a meeting topic.");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const isoDate = scheduledAt ? new Date(scheduledAt).toISOString() : null;
      const meeting = await createMeeting({
        title: title.trim(),
        host_name: hostName.trim() || "Alex Morgan",
        scheduled_at: isoDate,
        duration_minutes: duration,
        is_instant: false,
      });
      onScheduled(meeting);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to schedule meeting.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="modalBackdrop" role="dialog" aria-modal="true" aria-labelledby="schedule-modal-title">
      <form className="modalDialog" onSubmit={handleSubmit}>
        <div className="modalHeader">
          <h2 id="schedule-modal-title" className="modalTitle">Schedule Meeting</h2>
          <button type="button" className="modalCloseBtn" onClick={onClose} aria-label="Close">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="modalBody">
          <div className="formGroup">
            <label htmlFor="schedule-topic" className="formLabel">
              Topic
            </label>
            <input
              id="schedule-topic"
              type="text"
              className="formInput"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>

          <div className="formGroup">
            <label htmlFor="schedule-host" className="formLabel">
              Host Name
            </label>
            <input
              id="schedule-host"
              type="text"
              className="formInput"
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
            />
          </div>

          <div className={styles.row2}>
            <div className="formGroup">
              <label htmlFor="schedule-when" className="formLabel">
                When
              </label>
              <input
                id="schedule-when"
                type="datetime-local"
                className="formInput"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>

            <div className="formGroup">
              <label htmlFor="schedule-duration" className="formLabel">
                Duration
              </label>
              <select
                id="schedule-duration"
                className="formInput"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
              >
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={45}>45 min</option>
                <option value={60}>1 hour</option>
                <option value={90}>1 hr 30 min</option>
              </select>
            </div>
          </div>

          {error && <div className="formError">{error}</div>}
        </div>

        <div className="modalFooter">
          <button type="button" className="btn btnSecondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btnPrimary" disabled={isSaving}>
            {isSaving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const [section, setSection] = useState<"general" | "audio" | "video">("general");

  return (
    <div className="modalBackdrop" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
      <div className="modalDialog">
        <div className="modalHeader">
          <h2 id="settings-modal-title" className="modalTitle">Settings</h2>
          <button type="button" className="modalCloseBtn" onClick={onClose} aria-label="Close">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="modalBody">
          <div className={styles.settingsTabs}>
            {(["general", "audio", "video"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`${styles.settingsTab} ${section === tab ? styles.settingsTabActive : ""}`}
                onClick={() => setSection(tab)}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>

          {section === "general" && (
            <>
              <div className={styles.settingsItem}>
                <span>Signed in as</span>
                <span className={styles.settingsValue}>Alex Morgan (AM)</span>
              </div>
              <div className={styles.settingsItem}>
                <span>Pre-Join Preview</span>
                <span className={styles.settingsValue}>Always Enabled</span>
              </div>
            </>
          )}

          {section === "audio" && (
            <p className={styles.settingsNote}>
              Audio input and output use your browser&apos;s default microphone and speaker devices.
              You can mute or unmute before entering any meeting on the Pre-Join screen.
            </p>
          )}

          {section === "video" && (
            <p className={styles.settingsNote}>
              Camera streams at up to 720p HD with automatic fallback to audio-only if no camera is
              available or permission is denied.
            </p>
          )}
        </div>

        <div className="modalFooter">
          <button type="button" className="btn btnPrimary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
