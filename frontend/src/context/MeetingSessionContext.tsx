"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/dashboard/Navbar";
import { SideRail, type RailSection } from "@/components/dashboard/SideRail";
import { MeetingRoom } from "@/components/meeting/MeetingRoom";
import { useMediaStream, type UseMediaStreamReturn } from "@/hooks/useMediaStream";
import { getCurrentAccount, listMeetings } from "@/lib/api";
import type { Meeting, Participant } from "@/types/meeting";
import styles from "./MeetingSessionShell.module.css";

export interface ActiveMeetingSession {
  meeting: Meeting;
  participant: Participant;
  participantToken: string;
  participants: Participant[];
  livekitUrl: string | null;
  livekitToken: string | null;
  initialMuted: boolean;
  initialCameraOff: boolean;
  passcode: string;
}

export interface PendingWaitingSession {
  meeting: Meeting;
  participantId: string;
  participantToken: string;
  displayName: string;
  passcode: string;
  isMuted: boolean;
  isCameraOff: boolean;
}

interface MeetingSessionContextValue {
  activeSession: ActiveMeetingSession | null;
  isMinimized: boolean;
  media: UseMediaStreamReturn;
  pendingWaiting: PendingWaitingSession | null;
  clearPendingWaiting: () => void;
  startMeetingSession: (session: ActiveMeetingSession) => void;
  minimizeMeeting: (targetTab?: RailSection) => void;
  restoreMeeting: () => void;
  endMeetingSession: () => void;
}

const MeetingSessionContext = createContext<MeetingSessionContextValue | null>(null);

export function useMeetingSession(): MeetingSessionContextValue {
  const ctx = useContext(MeetingSessionContext);
  if (!ctx) {
    throw new Error("useMeetingSession must be used within a MeetingSessionProvider");
  }
  return ctx;
}

export function MeetingSessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const media = useMediaStream({ autoStart: false });

  const [activeSession, setActiveSession] = useState<ActiveMeetingSession | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [pendingWaiting, setPendingWaiting] = useState<PendingWaitingSession | null>(null);
  const [profileName, setProfileName] = useState("Alex Morgan");
  const [shellSearchQuery, setShellSearchQuery] = useState("");
  const [shellMeetings, setShellMeetings] = useState<Meeting[]>([]);

  useEffect(() => {
    if (!activeSession || isMinimized) return;
    let active = true;
    void getCurrentAccount()
      .then((account) => {
        if (active && account.name) setProfileName(account.name);
      })
      .catch(() => undefined);
    void listMeetings()
      .then((data) => {
        if (active) setShellMeetings(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeSession, isMinimized]);

  const startMeetingSession = useCallback((session: ActiveMeetingSession) => {
    setPendingWaiting(null);
    setActiveSession(session);
    setIsMinimized(false);
  }, []);

  const minimizeMeeting = useCallback(
    (targetTab?: RailSection) => {
      setIsMinimized(true);
      if (targetTab && targetTab !== "home") {
        router.push(`/?tab=${encodeURIComponent(targetTab)}`);
      } else {
        router.push("/");
      }
    },
    [router]
  );

  const restoreMeeting = useCallback(() => {
    if (!activeSession) return;
    setIsMinimized(false);
    router.push(`/meeting/${encodeURIComponent(activeSession.meeting.code)}`);
  }, [activeSession, router]);

  const endMeetingSession = useCallback(() => {
    setActiveSession(null);
    setIsMinimized(false);
  }, []);

  const clearPendingWaiting = useCallback(() => {
    setPendingWaiting(null);
  }, []);

  const handleMovedToWaitingRoom = useCallback(() => {
    if (!activeSession) return;
    const code = activeSession.meeting.code;
    setPendingWaiting({
      meeting: activeSession.meeting,
      participantId: activeSession.participant.id,
      participantToken: activeSession.participantToken,
      displayName: activeSession.participant.name,
      passcode: activeSession.passcode,
      isMuted: media.isMuted,
      isCameraOff: media.isCameraOff,
    });
    setActiveSession(null);
    setIsMinimized(false);
    router.push(`/meeting/${encodeURIComponent(code)}`);
  }, [activeSession, media.isCameraOff, media.isMuted, router]);

  return (
    <MeetingSessionContext.Provider
      value={{
        activeSession,
        isMinimized,
        media,
        pendingWaiting,
        clearPendingWaiting,
        startMeetingSession,
        minimizeMeeting,
        restoreMeeting,
        endMeetingSession,
      }}
    >
      {children}

      {activeSession && !isMinimized && (
        <div className={styles.embeddedBackdrop}>
          <Navbar
            profileName={activeSession.participant.is_host ? profileName : activeSession.participant.name}
            searchQuery={shellSearchQuery}
            onSearchChange={setShellSearchQuery}
            meetings={shellMeetings}
            onJoinOrStart={() => minimizeMeeting("home")}
            onNavigateBack={() => minimizeMeeting("home")}
            onNavigateForward={() => minimizeMeeting("calendar")}
            onHistoryClick={() => minimizeMeeting("home")}
            onOpenSettings={() => minimizeMeeting("home")}
          />
          <SideRail
            activeSection={null}
            onSelectSection={(section) => minimizeMeeting(section)}
            onOpenSettings={() => minimizeMeeting("home")}
          />
        </div>
      )}

      {activeSession && (
        <div
          className={
            isMinimized ? styles.meetingContainerMinimized : styles.meetingContainerEmbedded
          }
        >
          <MeetingRoom
            key={`${activeSession.meeting.code}:${activeSession.participant.id}`}
            meeting={activeSession.meeting}
            localParticipant={activeSession.participant}
            initialParticipants={activeSession.participants}
            livekitUrl={activeSession.livekitUrl}
            livekitToken={activeSession.livekitToken}
            participantToken={activeSession.participantToken}
            media={media}
            isMinimized={isMinimized}
            onRestore={restoreMeeting}
            onSessionEnded={endMeetingSession}
            onMovedToWaitingRoom={handleMovedToWaitingRoom}
          />
        </div>
      )}
    </MeetingSessionContext.Provider>
  );
}
