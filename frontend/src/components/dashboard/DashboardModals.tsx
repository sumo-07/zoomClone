"use client";

import React, { useEffect, useState } from "react";
import { CheckIcon, CloseIcon, CopyIcon, InfoIcon } from "@/components/Icons";
import { createMeeting, updateMeeting } from "@/lib/api";
import { copyInviteLink, formatMeetingCode, formatMeetingTimeRange, getDefaultRecurrenceCount, getMeetingDate, getStoredMeetingPasscode, parseMeetingCodeFromInput } from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./DashboardModals.module.css";

interface JoinModalProps {
  onClose: () => void;
  onJoin: (code: string, name: string) => void;
  defaultName?: string;
}

const STANDARD_RECURRENCE_COUNTS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 52];

function formatLocalDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function JoinMeetingModal({
  onClose,
  onJoin,
  defaultName = "Alex Morgan",
}: JoinModalProps) {
  const [input, setInput] = useState("");
  const [name, setName] = useState(defaultName);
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
  onScheduled?: (meeting: Meeting) => void;
  onUpdated?: (meeting: Meeting) => void;
  initialDate?: Date | null;
  initialMeeting?: Meeting;
}

export function ScheduleMeetingModal({
  onClose,
  onScheduled,
  onUpdated,
  initialDate,
  initialMeeting,
}: ScheduleModalProps) {
  const [title, setTitle] = useState("Team Sync");
  const [description, setDescription] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [scheduledEnd, setScheduledEnd] = useState("");
  const [timezoneName, setTimezoneName] = useState("UTC");
  const [recurrence, setRecurrence] = useState<"never" | "daily" | "weekly" | "monthly">("never");
  const [recurrenceCount, setRecurrenceCount] = useState(10);
  const [hasCustomRecurrenceCount, setHasCustomRecurrenceCount] = useState(false);
  const [invitees, setInvitees] = useState("");
  const [passcode, setPasscode] = useState("");
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [hostVideo, setHostVideo] = useState(true);
  const [participantVideo, setParticipantVideo] = useState(true);
  const [audioType, setAudioType] = useState<"computer" | "telephone" | "both">("computer");
  const [joinBeforeHostMinutes, setJoinBeforeHostMinutes] = useState(5);
  const [muteOnEntry, setMuteOnEntry] = useState(false);
  const [recordLocally, setRecordLocally] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialMeeting) {
      const start = getMeetingDate(initialMeeting);
      if (start) {
        setScheduledAt(formatLocalDateTime(start));
        setScheduledEnd(formatLocalDateTime(new Date(start.getTime() + (initialMeeting.duration_minutes || 30) * 60_000)));
      }
      setTitle(initialMeeting.title);
      setDescription(initialMeeting.description || "");
      setTimezoneName(initialMeeting.timezone_name || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
      const initialRecurrence = (initialMeeting.recurrence || "never") as typeof recurrence;
      const initialCount = initialMeeting.recurrence_count || 1;
      setRecurrence(initialRecurrence);
      setRecurrenceCount(initialCount);
      setHasCustomRecurrenceCount(
        initialRecurrence !== "never" &&
          Boolean(start) &&
          initialCount !== getDefaultRecurrenceCount(initialRecurrence, start as Date)
      );
      setInvitees(initialMeeting.invitees || "");
      setPasscode(initialMeeting.passcode || getStoredMeetingPasscode(initialMeeting.code) || "");
      setWaitingRoom(Boolean(initialMeeting.waiting_room));
      setHostVideo(initialMeeting.host_video !== false);
      setParticipantVideo(initialMeeting.participant_video !== false);
      setAudioType((initialMeeting.audio_type || "computer") as typeof audioType);
      setJoinBeforeHostMinutes(initialMeeting.join_before_host_minutes ?? 5);
      setMuteOnEntry(Boolean(initialMeeting.mute_on_entry));
      setRecordLocally(Boolean(initialMeeting.record_locally));
      return;
    }
    const start = initialDate ? new Date(initialDate) : new Date(Date.now() + 60 * 60 * 1000);
    if (!initialDate) start.setMinutes(0, 0, 0);
    setScheduledAt(formatLocalDateTime(start));
    setScheduledEnd(formatLocalDateTime(new Date(start.getTime() + 30 * 60_000)));
    setHasCustomRecurrenceCount(false);
    setTimezoneName(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
    const random = new Uint32Array(1);
    window.crypto.getRandomValues(random);
    setPasscode(String(100000 + (random[0] % 900000)));
  }, [initialDate, initialMeeting]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please enter a meeting topic.");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const startDate = new Date(scheduledAt);
      const endDate = new Date(scheduledEnd);
      if (!scheduledAt || Number.isNaN(startDate.getTime()) || endDate <= startDate) {
        setError("Choose a valid start and end time.");
        return;
      }
      const duration = Math.max(5, Math.round((endDate.getTime() - startDate.getTime()) / 60_000));
      if (duration > 1440) {
        setError("Meeting duration cannot be longer than 24 hours.");
        return;
      }
      const cleanPasscode = passcode.trim();
      if ((!initialMeeting && !/^\d{6}$/.test(cleanPasscode)) || (cleanPasscode && !/^\d{6}$/.test(cleanPasscode))) {
        setError("Passcode must be 6 digits.");
        return;
      }
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        scheduled_at: startDate.toISOString(),
        duration_minutes: duration,
        is_instant: false,
        timezone_name: timezoneName,
        recurrence,
        recurrence_count: recurrence === "never" ? 1 : recurrenceCount,
        invitees: invitees.trim() || null,
        passcode: cleanPasscode || null,
        waiting_room: waitingRoom,
        host_video: hostVideo,
        participant_video: participantVideo,
        audio_type: audioType,
        join_before_host_minutes: joinBeforeHostMinutes,
        mute_on_entry: muteOnEntry,
        record_locally: recordLocally,
      };
      if (initialMeeting) {
        const meeting = await updateMeeting(initialMeeting.code, payload);
        onUpdated?.({ ...meeting, passcode: passcode.trim() || null });
      } else {
        const meeting = await createMeeting(payload);
        onScheduled?.(meeting);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to schedule meeting.");
    } finally {
      setIsSaving(false);
    }
  };

  const parsedStartDate = scheduledAt ? new Date(scheduledAt) : new Date();
  const validStartDate = Number.isNaN(parsedStartDate.getTime()) ? new Date() : parsedStartDate;
  const defaultRecurrenceCount =
    recurrence === "never" ? 1 : getDefaultRecurrenceCount(recurrence, validStartDate);
  const recurrenceCountOptions = Array.from(
    new Set([
      ...STANDARD_RECURRENCE_COUNTS,
      ...(defaultRecurrenceCount >= 2 ? [defaultRecurrenceCount] : []),
      ...(recurrence !== "never" && recurrenceCount >= 2 ? [recurrenceCount] : []),
    ])
  ).sort((a, b) => a - b);

  return (
    <div className="modalBackdrop" role="dialog" aria-modal="true" aria-labelledby="schedule-modal-title">
      <form className={`modalDialog ${styles.scheduleDialog}`} onSubmit={handleSubmit}>
        <div className="modalHeader">
          <h2 id="schedule-modal-title" className="modalTitle">{initialMeeting ? "Edit Meeting" : "Schedule Meeting"}</h2>
          <button type="button" className="modalCloseBtn" onClick={onClose} aria-label="Close">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className={`modalBody ${styles.scheduleBody}`}>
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
            <label htmlFor="schedule-description" className="formLabel">
              Description <span className={styles.optionalLabel}>Optional</span>
            </label>
            <textarea
              id="schedule-description"
              className={`formInput ${styles.descriptionInput}`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Add a description"
            />
          </div>

          <div className={styles.row2}>
            <div className="formGroup">
              <label htmlFor="schedule-start" className="formLabel">Start</label>
              <input
                id="schedule-start"
                type="datetime-local"
                className="formInput"
                value={scheduledAt}
                onChange={(e) => {
                  const nextValue = e.target.value;
                  setScheduledAt(nextValue);
                  if (recurrence !== "never" && !hasCustomRecurrenceCount) {
                    const nextStart = new Date(nextValue);
                    if (!Number.isNaN(nextStart.getTime())) {
                      setRecurrenceCount(getDefaultRecurrenceCount(recurrence, nextStart));
                    }
                  }
                }}
                required
              />
            </div>
            <div className="formGroup">
              <label htmlFor="schedule-end" className="formLabel">End</label>
              <input id="schedule-end" type="datetime-local" className="formInput" value={scheduledEnd} onChange={(e) => setScheduledEnd(e.target.value)} required />
            </div>
          </div>

          <div className={styles.row2}>
            <div className="formGroup">
              <label htmlFor="schedule-timezone" className="formLabel">Time zone</label>
              <input id="schedule-timezone" className="formInput" value={timezoneName} readOnly />
            </div>
            <div className="formGroup">
              <label htmlFor="schedule-repeat" className="formLabel">Repeat</label>
              <select
                id="schedule-repeat"
                className="formInput"
                value={recurrence}
                onChange={(e) => {
                  const next = e.target.value as typeof recurrence;
                  setRecurrence(next);
                  setHasCustomRecurrenceCount(false);
                  if (next !== "never") {
                    setRecurrenceCount(getDefaultRecurrenceCount(next, validStartDate));
                  }
                }}
              >
                <option value="never">Never</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
              </select>
            </div>
          </div>

          {recurrence !== "never" && (
            <div className="formGroup">
              <label htmlFor="schedule-repeat-count" className="formLabel">Occurrences</label>
              <select
                id="schedule-repeat-count"
                className="formInput"
                value={recurrenceCount}
                onChange={(e) => {
                  setRecurrenceCount(Number(e.target.value));
                  setHasCustomRecurrenceCount(true);
                }}
              >
                {recurrenceCountOptions.map((count) => {
                  const isDefault = count === defaultRecurrenceCount;
                  const suffix = isDefault
                    ? recurrence === "monthly"
                      ? validStartDate.getMonth() === 11
                        ? " (12 months)"
                        : " (rest of year)"
                      : " (rest of month)"
                    : "";
                  return (
                    <option key={count} value={count}>
                      {count} meetings{suffix}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="formGroup">
            <label htmlFor="schedule-invitees" className="formLabel">Invitees</label>
            <textarea id="schedule-invitees" className={`formInput ${styles.descriptionInput}`} rows={2} maxLength={4000} placeholder="Add names or email addresses, separated by commas" value={invitees} onChange={(e) => setInvitees(e.target.value)} />
            <span className={styles.helperText}>Invitees are saved with this meeting. Sending invitations requires a connected calendar or email service.</span>
          </div>

          <details className={styles.advancedSection}>
            <summary>Meeting ID and security</summary>
            <div className={styles.advancedGrid}>
              <div className="formGroup"><label className="formLabel">Meeting ID</label><div className={styles.generatedId}>Generate automatically</div></div>
              <div className="formGroup">
                <label htmlFor="schedule-passcode" className="formLabel">Passcode</label>
                <div className={styles.passcodeControl}>
                  <input id="schedule-passcode" className="formInput" value={passcode} maxLength={6} inputMode="numeric" pattern="[0-9]{6}" onChange={(e) => setPasscode(e.target.value.replace(/\D/g, "").slice(0, 6))} required={!initialMeeting} aria-describedby="schedule-passcode-help" />
                  <span className={styles.passcodeInfoWrap}>
                    <button type="button" className={styles.passcodeInfoButton} aria-label="Passcode information" aria-describedby="schedule-passcode-tooltip">
                      <InfoIcon size={17} />
                    </button>
                    <span id="schedule-passcode-tooltip" className={styles.passcodeTooltip} role="tooltip">
                      The passcode will be embedded in the invite link. Users joining with the invite link won’t have to enter it manually. A numeric passcode will be generated for users who dial in from a phone or room system.
                    </span>
                  </span>
                </div>
                <span id="schedule-passcode-help" className={styles.helperText}>Only people with the invite link or passcode can join.</span>
              </div>
              <label className={styles.checkRow}><input type="checkbox" checked={waitingRoom} onChange={(e) => setWaitingRoom(e.target.checked)} /> Waiting room</label>
              <span className={styles.helperText}>Only guests admitted by the host can join the meeting.</span>
            </div>
          </details>

          <details className={styles.advancedSection}>
            <summary>Video, audio, and meeting options</summary>
            <div className={styles.advancedGrid}>
              <label className={styles.checkRow}><input type="checkbox" checked={hostVideo} onChange={(e) => setHostVideo(e.target.checked)} /> Host video on</label>
              <label className={styles.checkRow}><input type="checkbox" checked={participantVideo} onChange={(e) => setParticipantVideo(e.target.checked)} /> Participant video on</label>
              <div className="formGroup"><label htmlFor="schedule-audio" className="formLabel">Audio</label><select id="schedule-audio" className="formInput" value={audioType} onChange={(e) => setAudioType(e.target.value as typeof audioType)}><option value="computer">Computer audio</option></select><span className={styles.helperText}>Browser meetings use computer audio.</span></div>
              <div className="formGroup"><label htmlFor="schedule-join-before" className="formLabel">Allow joining before host</label><select id="schedule-join-before" className="formInput" value={joinBeforeHostMinutes} onChange={(e) => setJoinBeforeHostMinutes(Number(e.target.value))}><option value={0}>Off</option><option value={5}>5 minutes</option><option value={10}>10 minutes</option><option value={15}>15 minutes</option></select></div>
              <label className={styles.checkRow}><input type="checkbox" checked={muteOnEntry} onChange={(e) => setMuteOnEntry(e.target.checked)} /> Mute participants upon entry</label>
              <label className={styles.checkRow}><input type="checkbox" checked={recordLocally} onChange={(e) => setRecordLocally(e.target.checked)} /> Record locally</label>
            </div>
          </details>

          {error && <div className="formError">{error}</div>}
        </div>

        <div className="modalFooter">
          <button type="button" className="btn btnSecondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btnPrimary" disabled={isSaving}>
            {isSaving ? "Saving..." : initialMeeting ? "Save changes" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ScheduleConfirmationModal({
  meeting,
  onClose,
}: {
  meeting: Meeting;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    if (await copyInviteLink(meeting.code, meeting.passcode)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="modalBackdrop" role="dialog" aria-modal="true" aria-labelledby="scheduled-title">
      <div className={`modalDialog ${styles.confirmationDialog}`}>
        <div className="modalHeader">
          <h2 id="scheduled-title" className="modalTitle">Meeting scheduled</h2>
          <button type="button" className="modalCloseBtn" onClick={onClose} aria-label="Close"><CloseIcon size={18} /></button>
        </div>
        <div className="modalBody">
          <div className={styles.confirmationTitle}>{meeting.title}</div>
          <p className={styles.helperText}>{formatMeetingTimeRange(meeting.scheduled_at, meeting.duration_minutes)}</p>
          <div className={styles.confirmationRow}><span>Meeting ID</span><strong>{formatMeetingCode(meeting.code)}</strong></div>
          {meeting.passcode && <div className={styles.confirmationRow}><span>Passcode</span><strong>{meeting.passcode}</strong></div>}
          {meeting.series_id && <p className={styles.helperText}>This is the first of {meeting.recurrence_count} recurring meetings.</p>}
        </div>
        <div className="modalFooter">
          <button type="button" className="btn btnSecondary" onClick={onClose}>Done</button>
          <button type="button" className="btn btnPrimary" onClick={() => void handleCopy()}>
            {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
            {copied ? "Invite link copied" : "Copy invite link"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  onClose,
  profileName,
  onSaveProfileName,
  onSignOut,
}: {
  onClose: () => void;
  profileName: string;
  onSaveProfileName: (name: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [section, setSection] = useState<"general" | "audio" | "video">("general");
  const [name, setName] = useState(profileName);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => setName(profileName), [profileName]);

  const handleSaveName = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setSaveError("Enter a name before saving.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await onSaveProfileName(cleanName);
      setSaved(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Unable to save your name.");
    } finally {
      setSaving(false);
    }
  };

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
                <div className={styles.profileNameEditor}>
                  <input
                    aria-label="Default user name"
                    className="formInput"
                    maxLength={120}
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setSaved(false);
                    }}
                  />
                  <button
                    type="button"
                    className="btn btnSecondary"
                    disabled={saving}
                    onClick={() => void handleSaveName()}
                  >
                    {saving ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
              {saveError && (
                <p className={styles.settingsError} role="alert">
                  {saveError}
                </p>
              )}
              {saved && (
                <p className={styles.settingsSuccess} role="status">
                  Name saved for all sessions.
                </p>
              )}
              <div className={styles.settingsItem}>
                <span>Pre-Join Preview</span>
                <span className={styles.settingsValue}>Always Enabled</span>
              </div>
              <button type="button" className="btn btnSecondary" onClick={() => void onSignOut()}>Sign out</button>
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
