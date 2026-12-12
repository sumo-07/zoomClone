"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { MeetingRoom } from "@/components/meeting/MeetingRoom";
import { PreJoinScreen } from "@/components/meeting/PreJoinScreen";
import { WaitingRoomScreen } from "@/components/meeting/WaitingRoomScreen";
import { useMediaStream } from "@/hooks/useMediaStream";
import { getMeeting, getWaitingRoomStatus, joinMeeting, leaveMeeting } from "@/lib/api";
import type { Meeting, Participant, WaitingRoomStatus } from "@/types/meeting";
import styles from "./page.module.css";

export default function MeetingPage() {
  const router = useRouter();
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();

  const rawCode = params?.code ?? "";
  const meetingCode = decodeURIComponent(rawCode).replace(/\s+/g, "");
  const initialName = searchParams.get("name") || "Alex Morgan";
  const initialPasscode = searchParams.get("pwd") || "";
  const occurrenceAt = searchParams.get("occurrence");

  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [loadingMeeting, setLoadingMeeting] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isHostSession, setIsHostSession] = useState(false);

  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinedState, setJoinedState] = useState<{
    meeting: Meeting;
    participant: Participant;
    participants: Participant[];
    livekitUrl: string | null;
    livekitToken: string | null;
    participantToken: string;
    passcode: string;
  } | null>(null);
  const [waitingState, setWaitingState] = useState<{
    participantId: string;
    participantToken: string;
    displayName: string;
    passcode: string;
    isMuted: boolean;
    isCameraOff: boolean;
  } | null>(null);
  const [waitingStatus, setWaitingStatus] = useState<WaitingRoomStatus>("waiting");

  const media = useMediaStream({ autoStart: false });

  useEffect(() => {
    document.title = meeting?.title || meetingCode || "Meeting";
  }, [meeting?.title, meetingCode]);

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
      const hasHostSession = typeof window !== "undefined" && Boolean(
        sessionStorage.getItem(`zoom_host_token_${meetingCode}`) ||
        sessionStorage.getItem(`zoom_host_intent_${meetingCode}`) === "1"
      );
      setIsHostSession(hasHostSession);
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
        occurrence_at: occurrenceAt ?? undefined,
        passcode,
        is_muted: isMuted,
        is_camera_off: isCameraOff,
      });
      if (res.participant.is_waiting) {
        setMeeting(res.meeting);
        setWaitingState({
          participantId: res.participant.id,
          participantToken: res.participant_token,
          displayName: res.participant.name,
          passcode,
          isMuted,
          isCameraOff,
        });
        setWaitingStatus("waiting");
      } else {
        setJoinedState({
          meeting: res.meeting,
          participant: res.participant,
          participants: res.participants ?? [res.participant],
          livekitUrl: res.livekit_url ?? null,
          livekitToken: res.livekit_token ?? null,
          participantToken: res.participant_token,
          passcode,
        });
      }
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Unable to join this meeting."
      );
    } finally {
      setIsJoining(false);
    }
  };

  useEffect(() => {
    if (!waitingState) return;
    let cancelled = false;
    let retryTimer: number | undefined;

    const checkStatus = async () => {
      try {
        const status = await getWaitingRoomStatus(meetingCode, waitingState.participantId, waitingState.participantToken);
        if (cancelled) return;
        setWaitingStatus(status);
        if (status === "admitted") {
          setIsJoining(true);
          const res = await joinMeeting(meetingCode, {
            name: waitingState.displayName,
            participant_id: waitingState.participantId,
            participant_token: waitingState.participantToken,
            passcode: waitingState.passcode,
            is_muted: waitingState.isMuted,
            is_camera_off: waitingState.isCameraOff,
          });
          if (!cancelled) {
            setJoinedState({
              meeting: res.meeting,
              participant: res.participant,
              participants: res.participants ?? [res.participant],
              livekitUrl: res.livekit_url ?? null,
              livekitToken: res.livekit_token ?? null,
              participantToken: res.participant_token,
              passcode: waitingState.passcode,
            });
            setWaitingState(null);
          }
          setIsJoining(false);
          return;
        }
        if (status === "waiting") retryTimer = window.setTimeout(checkStatus, 2000);
      } catch {
        if (!cancelled) {
          setIsJoining(false);
          retryTimer = window.setTimeout(checkStatus, 3000);
        }
      }
    };

    void checkStatus();
    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [meetingCode, waitingState]);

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
          <h1 className={styles.statusTitle}>
            {loadError.toLowerCase().includes("expired") ? "Meeting ID Expired" : "Unable to Join Meeting"}
          </h1>
          <p className={styles.statusText}>{loadError}</p>
          <Link href="/" className="btn btnPrimary">
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  if (
    meeting?.status === "ended" &&
    !joinedState &&
    (!isHostSession || !meeting.can_restart)
  ) {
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
        participantToken={joinedState.participantToken}
        media={media}
        onMovedToWaitingRoom={() => {
          setWaitingState({
            participantId: joinedState.participant.id,
            participantToken: joinedState.participantToken,
            displayName: joinedState.participant.name,
            passcode: joinedState.passcode,
            isMuted: media.isMuted,
            isCameraOff: media.isCameraOff,
          });
          setWaitingStatus("waiting");
          setJoinedState(null);
        }}
      />
    );
  }

  if (waitingState) {
    return (
      <WaitingRoomScreen
        meeting={meeting ?? { id: "", code: meetingCode, title: "Meeting", status: "scheduled" }}
        displayName={waitingState.displayName}
        status={waitingStatus}
        stream={media.stream}
        isMuted={media.isMuted}
        isCameraOff={media.isCameraOff}
        onToggleMic={() => {
          if (!media.hasAudioTrack) void media.enableMicrophone();
          else media.toggleMic();
        }}
        onToggleCamera={() => {
          if (!media.hasVideoTrack) void media.enableCamera();
          else media.toggleCamera();
        }}
        onLeave={() => {
          if (waitingStatus === "waiting") {
            void leaveMeeting(meetingCode, waitingState.participantId, waitingState.participantToken);
          }
          media.stopAllTracks();
          router.push("/");
        }}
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
      requiresPasscode={Boolean(meeting?.requires_passcode && !isHostSession)}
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
