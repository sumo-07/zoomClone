"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { type RailSection } from "@/components/dashboard/SideRail";
import { MeetingRoom } from "@/components/meeting/MeetingRoom";
import { WorkplaceMeetingShell } from "@/components/meeting/WorkplaceMeetingShell";
import { useMediaStream, type UseMediaStreamReturn } from "@/hooks/useMediaStream";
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
  const pathname = usePathname();
  const media = useMediaStream({ autoStart: false });
  const mediaRef = useRef(media);
  mediaRef.current = media;

  const [activeSession, setActiveSession] = useState<ActiveMeetingSession | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isPipDragged, setIsPipDragged] = useState(false);
  const [isDraggingPip, setIsDraggingPip] = useState(false);
  const [pendingWaiting, setPendingWaiting] = useState<PendingWaitingSession | null>(null);
  const meetingContainerRef = useRef<HTMLDivElement | null>(null);
  const pipDragRef = useRef<{
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    width: number;
    height: number;
  } | null>(null);
  const activeMeetingCode = activeSession?.meeting.code ?? null;

  useEffect(() => {
    if (!activeMeetingCode) return;
    const isOnActiveMeetingRoute =
      pathname === `/meeting/${activeMeetingCode}` ||
      pathname === `/meeting/${encodeURIComponent(activeMeetingCode)}`;
    setIsMinimized(!isOnActiveMeetingRoute);
  }, [pathname, activeMeetingCode]);

  const startMeetingSession = useCallback((session: ActiveMeetingSession) => {
    const currentMedia = mediaRef.current;
    currentMedia.setMutedState(session.initialMuted);
    currentMedia.setCameraOff(session.initialCameraOff);
    const wantAudio = !session.initialMuted;
    const wantVideo = !session.initialCameraOff;
    if ((wantAudio && !currentMedia.hasAudioTrack) || (wantVideo && !currentMedia.hasVideoTrack)) {
      void currentMedia.ensureLiveMedia(wantAudio, wantVideo);
    }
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

  // Reset PiP drag position whenever returning to full meeting view or ending session.
  useEffect(() => {
    if (!isMinimized) {
      setIsPipDragged(false);
      setIsDraggingPip(false);
      pipDragRef.current = null;
      const el = meetingContainerRef.current;
      if (el) {
        el.style.removeProperty("--pip-left");
        el.style.removeProperty("--pip-top");
      }
    }
  }, [isMinimized]);

  useEffect(() => {
    if (!isDraggingPip) return;

    const handlePointerMove = (ev: PointerEvent) => {
      const drag = pipDragRef.current;
      const el = meetingContainerRef.current;
      if (!drag || !el) return;

      const margin = 8;
      const maxLeft = Math.max(margin, window.innerWidth - drag.width - margin);
      const maxTop = Math.max(margin, window.innerHeight - drag.height - margin);
      const nextLeft = Math.min(Math.max(margin, drag.origLeft + (ev.clientX - drag.startX)), maxLeft);
      const nextTop = Math.min(Math.max(margin, drag.origTop + (ev.clientY - drag.startY)), maxTop);

      el.style.setProperty("--pip-left", `${Math.round(nextLeft)}px`);
      el.style.setProperty("--pip-top", `${Math.round(nextTop)}px`);
      setIsPipDragged((prev) => (prev ? prev : true));
    };

    const handlePointerUp = () => {
      setIsDraggingPip(false);
      pipDragRef.current = null;
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [isDraggingPip]);

  const handlePipPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isMinimized) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if ((e.target as HTMLElement).closest("button")) return;

      const el = meetingContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();

      e.preventDefault();
      pipDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origLeft: rect.left,
        origTop: rect.top,
        width: rect.width,
        height: rect.height,
      };
      setIsDraggingPip(true);
    },
    [isMinimized]
  );

  const meetingContainerClass = isMinimized
    ? [
        styles.meetingContainerMinimized,
        isPipDragged ? styles.meetingContainerDragged : "",
        isDraggingPip ? styles.meetingContainerDragging : "",
      ]
        .filter(Boolean)
        .join(" ")
    : styles.meetingContainerEmbedded;

  const contextValue = useMemo(
    () => ({
      activeSession,
      isMinimized,
      media,
      pendingWaiting,
      clearPendingWaiting,
      startMeetingSession,
      minimizeMeeting,
      restoreMeeting,
      endMeetingSession,
    }),
    [
      activeSession,
      isMinimized,
      media,
      pendingWaiting,
      clearPendingWaiting,
      startMeetingSession,
      minimizeMeeting,
      restoreMeeting,
      endMeetingSession,
    ]
  );

  return (
    <MeetingSessionContext.Provider
      value={contextValue}
    >
      {children}

      {activeSession && !isMinimized && (
        <WorkplaceMeetingShell
          profileName={activeSession.participant.is_host ? undefined : activeSession.participant.name}
          onNavigateTab={(section) => minimizeMeeting(section)}
        />
      )}

      {activeSession && (
        <div
          ref={meetingContainerRef}
          className={meetingContainerClass}
          onPointerDown={isMinimized ? handlePipPointerDown : undefined}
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
