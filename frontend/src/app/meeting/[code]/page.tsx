"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { MeetingRoom } from "@/components/meeting/MeetingRoom";
import { PreJoinScreen } from "@/components/meeting/PreJoinScreen";
import { useMediaStream } from "@/hooks/useMediaStream";
import { getMeeting, joinMeeting } from "@/lib/api";
import type { Meeting, Participant } from "@/types/meeting";
import styles from "./page.module.css";

export default function MeetingPage() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();

  const rawCode = params?.code ?? "";
  const meetingCode = decodeURIComponent(rawCode).replace(/\s+/g, "");
  const initialName = searchParams.get("name") || "Alex Morgan";
  const initialPasscode = searchParams.get("pwd") || "";

  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [loadingMeeting, setLoadingMeeting] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinedState, setJoinedState] = useState<{
    meeting: Meeting;
    participant: Participant;
    participants: Participant[];
    livekitUrl: string | null;
    livekitToken: string | null;
  } | null>(null);

  const media = useMediaStream({ autoStart: false });

  const requestAndEnableMedia = async () => {
    const acquired = await media.retryMedia();
    if (acquired) {
      media.setMutedState(false);
      if (media.isCameraOff) media.toggleCamera();
    }
  };

  useEffect(() => {
    if (!meetingCode) return;
    let cancelled = false;

    async function load() {
      setLoadingMeeting(true);
      setLoadError(null);
      try {
        const data = await getMeeting(meetingCode);
        if (!cancelled) {
          setMeeting(data);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Meeting not found or unavailable."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingMeeting(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [meetingCode]);

  const handleJoin = async (displayName: string, passcode: string) => {
    setIsJoining(true);
    setJoinError(null);
    try {
      const hostToken =
        typeof window !== "undefined"
          ? sessionStorage.getItem(`zoom_host_token_${meetingCode}`)
          : null;
      const hasHostIntent =
        typeof window !== "undefined"
          ? sessionStorage.getItem(`zoom_host_intent_${meetingCode}`) === "1"
          : false;
      const isHost = Boolean(hostToken || hasHostIntent);
      const isMuted = media.isMuted || (!isHost && Boolean(meeting?.mute_on_entry));
      const videoAllowed = isHost
        ? meeting?.host_video !== false
        : meeting?.participant_video !== false;
      const isCameraOff = media.isCameraOff || !videoAllowed;
      if (isMuted !== media.isMuted) media.setMutedState(isMuted);
      if (isCameraOff && !media.isCameraOff) media.toggleCamera();
      const res = await joinMeeting(meetingCode, {
        name: displayName,
        is_host: isHost,
        host_token: hostToken ?? undefined,
        passcode,
        is_muted: isMuted,
        is_camera_off: isCameraOff,
      });
      setJoinedState({
        meeting: res.meeting,
        participant: res.participant,
        participants: res.participants ?? [res.participant],
        livekitUrl: res.livekit_url ?? null,
        livekitToken: res.livekit_token ?? null,
      });
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Unable to join this meeting."
      );
    } finally {
      setIsJoining(false);
    }
  };

  if (loadingMeeting) {
    return (
      <div className={styles.statusScreen}>
        <div className={styles.statusCard}>
          <h1 className={styles.statusTitle}>Preparing Meeting...</h1>
          <p className={styles.statusText}>Connecting to Zoom Workplace</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={styles.statusScreen}>
        <div className={styles.statusCard}>
          <h1 className={styles.statusTitle}>Unable to Join Meeting</h1>
          <p className={styles.statusText}>{loadError}</p>
          <Link href="/" className="btn btnPrimary">
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  if (meeting?.status === "ended" && !joinedState) {
    return (
      <div className={styles.statusScreen}>
        <div className={styles.statusCard}>
          <h1 className={styles.statusTitle}>Meeting Has Ended</h1>
          <p className={styles.statusText}>
            This meeting ({meeting.title}) has already been ended by the host.
          </p>
          <Link href="/" className="btn btnPrimary">
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  if (joinedState) {
    return (
      <MeetingRoom
        meeting={joinedState.meeting}
        localParticipant={joinedState.participant}
        initialParticipants={joinedState.participants}
        livekitUrl={joinedState.livekitUrl}
        livekitToken={joinedState.livekitToken}
        media={media}
      />
    );
  }

  return (
    <PreJoinScreen
      meeting={meeting}
      meetingCode={meetingCode}
      initialName={initialName}
      stream={media.stream}
      isMuted={media.isMuted}
      isCameraOff={media.isCameraOff}
      hasVideoTrack={media.hasVideoTrack}
      permissionError={media.permissionError}
      isJoining={isJoining}
      joinError={joinError}
      requiresPasscode={Boolean(meeting?.requires_passcode)}
      initialPasscode={initialPasscode}
      onToggleMic={() => {
        if (!media.hasAudioTrack) void requestAndEnableMedia();
        else media.toggleMic();
      }}
      onToggleCamera={() => {
        if (!media.hasVideoTrack) void requestAndEnableMedia();
        else media.toggleCamera();
      }}
      onRequestMedia={requestAndEnableMedia}
      onContinueWithoutMedia={() => {
        media.setMutedState(true);
        if (!media.isCameraOff) media.toggleCamera();
      }}
      onJoin={(name, passcode) => handleJoin(name, passcode)}
    />
  );
}
