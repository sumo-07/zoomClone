"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionTiles } from "@/components/dashboard/ActionTiles";
import { ClockWidget } from "@/components/dashboard/ClockWidget";
import {
  JoinMeetingModal,
  ScheduleMeetingModal,
  SettingsModal,
} from "@/components/dashboard/DashboardModals";
import { MeetingList } from "@/components/dashboard/MeetingList";
import { type DashboardTab, Navbar } from "@/components/dashboard/Navbar";
import { createMeeting, listMeetings } from "@/lib/api";
import type { Meeting } from "@/types/meeting";
import styles from "./page.module.css";

export default function DashboardPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DashboardTab>("home");
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const fetchMeetings = useCallback(async () => {
    try {
      setError(null);
      const data = await listMeetings();
      setMeetings(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load meetings from server."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMeetings();
  }, [fetchMeetings]);

  const navigateToMeeting = (code: string, name?: string) => {
    const query = name ? `?name=${encodeURIComponent(name)}` : "";
    router.push(`/meeting/${encodeURIComponent(code)}${query}`);
  };

  const handleNewMeeting = async () => {
    if (isCreating) return;
    setIsCreating(true);
    setError(null);
    try {
      const meeting = await createMeeting({
        title: "Alex Morgan's Zoom Meeting",
        host_name: "Alex Morgan",
        is_instant: true,
      });
      navigateToMeeting(meeting.code, "Alex Morgan");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start meeting.");
      setIsCreating(false);
    }
  };

  const upcomingMeetings = meetings.filter(
    (m) => m.status === "scheduled" || m.status === "active"
  );
  const recentMeetings = meetings.filter((m) => m.status === "ended");
  const nextMeeting = upcomingMeetings[0] ?? null;

  return (
    <div className={styles.page}>
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenSettings={() => setShowSettingsModal(true)}
      />

      <main className={styles.main}>
        {error && (
          <div className={styles.errorBanner} role="alert">
            <span>{error}</span>
            <button type="button" className="btn btnSecondary" onClick={fetchMeetings}>
              Retry
            </button>
          </div>
        )}

        {activeTab === "home" ? (
          <div className={styles.homeGrid}>
            <div className={styles.leftCol}>
              <ActionTiles
                onNewMeeting={handleNewMeeting}
                onJoinMeeting={() => setShowJoinModal(true)}
                onScheduleMeeting={() => setShowScheduleModal(true)}
                onShareScreen={() => setShowJoinModal(true)}
                isCreating={isCreating}
              />
            </div>

            <div className={styles.rightCol}>
              <ClockWidget
                nextMeeting={nextMeeting}
                onStartMeeting={(code) => navigateToMeeting(code, "Alex Morgan")}
              />

              <MeetingList
                title="Upcoming Meetings"
                meetings={upcomingMeetings}
                emptyMessage={
                  isLoading
                    ? "Loading meetings..."
                    : "No upcoming meetings. Click Schedule or New Meeting to get started."
                }
                onJoinOrStart={(code) => navigateToMeeting(code, "Alex Morgan")}
                actionLabel="Start"
              />

              {recentMeetings.length > 0 && (
                <MeetingList
                  title="Recent Meetings"
                  meetings={recentMeetings.slice(0, 3)}
                  emptyMessage=""
                  onJoinOrStart={(code) => navigateToMeeting(code)}
                  actionLabel="Join"
                />
              )}
            </div>
          </div>
        ) : (
          <div className={styles.meetingsColumns}>
            <div className={styles.meetingsHeader}>
              <h1 className={styles.meetingsTitle}>Meetings</h1>
              <button
                type="button"
                className="btn btnPrimary"
                onClick={() => setShowScheduleModal(true)}
              >
                + Schedule Meeting
              </button>
            </div>

            <MeetingList
              title="Upcoming & Live"
              meetings={upcomingMeetings}
              emptyMessage={
                isLoading
                  ? "Loading meetings..."
                  : "No upcoming meetings scheduled."
              }
              onJoinOrStart={(code) => navigateToMeeting(code, "Alex Morgan")}
              actionLabel="Start"
            />

            <MeetingList
              title="Recorded / Ended"
              meetings={recentMeetings}
              emptyMessage="No recent meetings yet."
              onJoinOrStart={(code) => navigateToMeeting(code)}
              actionLabel="Join"
            />
          </div>
        )}
      </main>

      {showJoinModal && (
        <JoinMeetingModal
          onClose={() => setShowJoinModal(false)}
          onJoin={(code, name) => {
            setShowJoinModal(false);
            navigateToMeeting(code, name);
          }}
        />
      )}

      {showScheduleModal && (
        <ScheduleMeetingModal
          onClose={() => setShowScheduleModal(false)}
          onScheduled={(meeting) => {
            setShowScheduleModal(false);
            setMeetings((prev) => [meeting, ...prev]);
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal onClose={() => setShowSettingsModal(false)} />
      )}
    </div>
  );
}
