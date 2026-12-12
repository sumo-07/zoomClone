"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useWebRTC } from "@/hooks/useWebRTC";
import { endMeeting, getWaitingRoom, leaveMeeting, reportParticipant, updateControls } from "@/lib/api";
import type { UseMediaStreamReturn } from "@/hooks/useMediaStream";
import type { Meeting, Participant } from "@/types/meeting";
import { ControlBar } from "./ControlBar";
import { MeetingTopBar, type VideoViewMode } from "./MeetingTopBar";
import { ParticipantsSidebar } from "./ParticipantsSidebar";
import { VideoGrid } from "./VideoGrid";
import { CloseIcon } from "@/components/Icons";
import styles from "./MeetingRoom.module.css";

interface MeetingRoomProps {
  meeting: Meeting;
  localParticipant: Participant;
  initialParticipants: Participant[];
  livekitUrl?: string | null;
  livekitToken?: string | null;
  media: UseMediaStreamReturn;
  onMovedToWaitingRoom: () => void;
}

export function MeetingRoom({
  meeting,
  localParticipant,
  initialParticipants,
  livekitUrl,
  livekitToken,
  media,
  onMovedToWaitingRoom,
}: MeetingRoomProps) {
  const router = useRouter();
  const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
  const [askUnmuteOpen, setAskUnmuteOpen] = useState(false);
  const [askStartVideoOpen, setAskStartVideoOpen] = useState(false);
  const [isLocalHost, setIsLocalHost] = useState(localParticipant.is_host);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [terminationNotice, setTerminationNotice] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<VideoViewMode>("gallery");
  const [hideSelfView, setHideSelfView] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [topPopoverOpen, setTopPopoverOpen] = useState(false);
  const [barPopoverOpen, setBarPopoverOpen] = useState(false);
  const [hasConnectedOnce, setHasConnectedOnce] = useState(false);
  const [permissionToastDismissed, setPermissionToastDismissed] = useState(false);
  const [waitingParticipants, setWaitingParticipants] = useState<Participant[]>([]);
  const [waitingNotifications, setWaitingNotifications] = useState<Participant[]>([]);
  const seenWaitingIdsRef = useRef<Set<string> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleForceMute = useCallback(() => {
    media.setMutedState(true);
  }, [media]);

  const handleAskUnmute = useCallback(() => {
    setAskUnmuteOpen(true);
  }, []);

  const handleAskStartVideo = useCallback(() => setAskStartVideoOpen(true), []);
  const handleHostChanged = useCallback((role: string, hostToken?: string) => {
    const becameHost = role === "host";
    setIsLocalHost(becameHost);
    if (typeof window !== "undefined") {
      const tokenKey = `zoom_host_token_${meeting.code}`;
      if (becameHost && hostToken) window.sessionStorage.setItem(tokenKey, hostToken);
      else window.sessionStorage.removeItem(tokenKey);
    }
  }, [meeting.code]);

  const handleRemoved = useCallback(
    (reason?: string) => {
      media.stopAllTracks();
      setTerminationNotice(reason || "You have been removed from this meeting by the host.");
    },
    [media]
  );

  const handleMeetingEnded = useCallback(() => {
    media.stopAllTracks();
    setTerminationNotice("This meeting has been ended by the host.");
  }, [media]);

  const {
    participants,
    remoteStreams,
    isReconnecting,
    isConnected,
    setInitialParticipants,
    replaceVideoTrack,
    disconnect,
  } = useWebRTC({
    meetingCode: meeting.code,
    participantId: localParticipant.id,
    localStream: media.stream,
    livekitUrl,
    livekitToken,
    enabled: !terminationNotice,
    isMuted: media.isMuted,
    onForceMute: handleForceMute,
    onAskUnmute: handleAskUnmute,
    onAskStartVideo: handleAskStartVideo,
    onHostChanged: handleHostChanged,
    onMovedToWaitingRoom,
    onRemoved: handleRemoved,
    onMeetingEnded: handleMeetingEnded,
  });

  useEffect(() => {
    setInitialParticipants(initialParticipants);
  }, [initialParticipants, setInitialParticipants]);

  useEffect(() => {
    if (isConnected) {
      setHasConnectedOnce(true);
    }
  }, [isConnected]);

  useEffect(() => {
    if (media.permissionError) {
      setPermissionToastDismissed(false);
    }
  }, [media.permissionError]);

  const refreshWaitingParticipants = useCallback(async () => {
    if (!isLocalHost) return;
    try {
      const nextWaiting = await getWaitingRoom(meeting.code, localParticipant.id);
      const previousIds = seenWaitingIdsRef.current;
      seenWaitingIdsRef.current = new Set(nextWaiting.map((participant) => participant.id));
      setWaitingParticipants(nextWaiting);
      if (previousIds === null) {
        setWaitingNotifications(nextWaiting);
      } else {
        const newlyWaiting = nextWaiting.filter((participant) => !previousIds.has(participant.id));
        if (newlyWaiting.length) {
          setWaitingNotifications((current) => [
            ...current,
            ...newlyWaiting.filter((participant) => !current.some((item) => item.id === participant.id)),
          ]);
        }
      }
    } catch {
      setWaitingParticipants([]);
    }
  }, [isLocalHost, localParticipant.id, meeting.code]);

  useEffect(() => {
    if (!isLocalHost) return;
    void refreshWaitingParticipants();
    const timer = window.setInterval(() => void refreshWaitingParticipants(), 2500);
    return () => window.clearInterval(timer);
  }, [isLocalHost, refreshWaitingParticipants]);

  const handleWaitingRoomAction = useCallback(async (action: "admit" | "deny", participantId: string) => {
    setWaitingNotifications((current) => current.filter((participant) => participant.id !== participantId));
    await updateControls(meeting.code, localParticipant.id, {
      action,
      target_participant_id: participantId,
    });
    await refreshWaitingParticipants();
  }, [localParticipant.id, meeting.code, refreshWaitingParticipants]);

  const isInitialConnecting = !hasConnectedOnce && !isConnected;

  // Keep local participant's live media state reflected immediately in the grid/sidebar
  const mergedParticipants = participants.map((p) =>
    p.id === localParticipant.id
      ? {
          ...p,
          is_muted: media.isMuted,
          is_camera_off: media.isCameraOff,
          is_screen_sharing: media.isScreenSharing,
          is_host: isLocalHost,
          allow_multi_pin: p.allow_multi_pin,
        }
      : p
  );

  const hasLocal = mergedParticipants.some((p) => p.id === localParticipant.id);
  const displayParticipants = hasLocal
    ? mergedParticipants
    : [
        {
          ...localParticipant,
          is_host: isLocalHost,
          is_muted: media.isMuted,
          is_camera_off: media.isCameraOff,
          is_screen_sharing: media.isScreenSharing,
        },
        ...mergedParticipants,
      ];

  const handleToggleMic = async () => {
    if (!media.hasAudioTrack) {
      if (!(await media.enableMicrophone())) return;
      try {
        await updateControls(meeting.code, localParticipant.id, { action: "toggle_mute" });
      } catch {
        // Non-fatal; the WebSocket state will reconcile it.
      }
      return;
    }
    media.toggleMic();
    try {
      await updateControls(meeting.code, localParticipant.id, {
        action: "toggle_mute",
      });
    } catch {
      // Non-fatal; WS sync or next action will reconcile
    }
  };

  const handleToggleCamera = async () => {
    if (!media.hasVideoTrack) {
      if (!(await media.enableCamera())) return;
      try {
        await updateControls(meeting.code, localParticipant.id, { action: "toggle_video" });
      } catch {
        // Non-fatal.
      }
      return;
    }
    media.toggleCamera();
    try {
      await updateControls(meeting.code, localParticipant.id, {
        action: "toggle_video",
      });
    } catch {
      // Non-fatal
    }
  };

  const handleToggleScreenShare = async () => {
    if (media.isScreenSharing) {
      media.stopScreenShare((track) => {
        replaceVideoTrack(track);
      });
      return;
    }

    await media.startScreenShare((track) => {
      replaceVideoTrack(track);
    });
  };

  const handleAcceptUnmute = async () => {
    setAskUnmuteOpen(false);
    media.setMutedState(false);
    try {
      await updateControls(meeting.code, localParticipant.id, {
        action: "toggle_mute",
      });
    } catch {
      // Non-fatal
    }
  };

  const handleAcceptStartVideo = async () => {
    setAskStartVideoOpen(false);
    if (!media.hasVideoTrack) {
      if (!(await media.enableCamera())) return;
    } else if (media.isCameraOff) {
      media.toggleCamera();
    }
    try {
      await updateControls(meeting.code, localParticipant.id, { action: "toggle_video" });
    } catch {
      // The live room state will reconcile this request.
    }
  };

  const handleHostMuteParticipant = async (targetId: string) => {
    try {
      await updateControls(meeting.code, localParticipant.id, {
        action: "toggle_mute",
        target_participant_id: targetId,
      });
    } catch {
      // Ignore
    }
  };

  const handleHostAskUnmute = async (targetId: string) => {
    try {
      await updateControls(meeting.code, localParticipant.id, {
        action: "ask_unmute",
        target_participant_id: targetId,
      });
    } catch {
      // Ignore
    }
  };

  const handleHostAskStartVideo = async (targetId: string) => {
    await updateControls(meeting.code, localParticipant.id, {
      action: "ask_start_video",
      target_participant_id: targetId,
    }).catch(() => undefined);
  };

  const handleHostRename = async (targetId: string, name: string) => {
    await updateControls(meeting.code, localParticipant.id, {
      action: "rename",
      target_participant_id: targetId,
      display_name: name,
    }).catch(() => undefined);
  };

  const handleMakeHost = async (targetId: string) => {
    await updateControls(meeting.code, localParticipant.id, {
      action: "make_host",
      target_participant_id: targetId,
    }).catch(() => undefined);
  };

  const handleMoveToWaitingRoom = async (targetId: string) => {
    await updateControls(meeting.code, localParticipant.id, {
      action: "put_in_waiting_room",
      target_participant_id: targetId,
    }).catch(() => undefined);
    await refreshWaitingParticipants();
  };

  const handleToggleMultiPin = async (targetId: string) => {
    await updateControls(meeting.code, localParticipant.id, {
      action: "allow_multi_pin",
      target_participant_id: targetId,
    }).catch(() => undefined);
  };

  const handleTogglePin = (participantId: string) => {
    setPinnedIds((current) => {
      if (current.includes(participantId)) return current.filter((id) => id !== participantId);
      return isLocalHost || Boolean(displayParticipants.find((p) => p.id === localParticipant.id)?.allow_multi_pin)
        ? [...current, participantId]
        : [participantId];
    });
  };


  const handleHostRemoveParticipant = async (targetId: string) => {
    try {
      await updateControls(meeting.code, localParticipant.id, {
        action: "remove",
        target_participant_id: targetId,
      });
    } catch {
      // Ignore
    }
  };

  const handleHostMuteAll = async () => {
    try {
      await updateControls(meeting.code, localParticipant.id, {
        action: "mute_all",
      });
    } catch {
      // Ignore
    }
  };

  const handleLeave = async () => {
    disconnect();
    media.stopAllTracks();
    try {
      await leaveMeeting(meeting.code, localParticipant.id);
    } catch {
      // Proceed to dashboard regardless
    }
    router.push("/");
  };

  const handleEndForAll = async () => {
    disconnect();
    media.stopAllTracks();
    try {
      await endMeeting(meeting.code, localParticipant.id);
    } catch {
      // Proceed to dashboard
    }
    router.push("/");
  };

  const keepControlsOpen =
    isParticipantsOpen ||
    topPopoverOpen ||
    barPopoverOpen ||
    askUnmuteOpen ||
    isReconnecting ||
    isInitialConnecting;

  const resetHideTimer = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (!keepControlsOpen) {
      hideTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, 3500);
    }
  }, [keepControlsOpen]);

  useEffect(() => {
    resetHideTimer();
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
    };
  }, [resetHideTimer]);

  if (terminationNotice) {
    return (
      <div className={styles.endedCard}>
        <div className={styles.endedBox}>
          <h1 className={styles.endedTitle}>Meeting Ended</h1>
          <p className={styles.endedDesc}>{terminationNotice}</p>
          <button
            type="button"
            className="btn btnPrimary"
            onClick={() => router.push("/")}
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

  const effectiveControlsVisible = controlsVisible || keepControlsOpen;
  const hostName =
    meeting.host_name ||
    displayParticipants.find((p) => p.is_host)?.name ||
    undefined;

  return (
    <div
      className={styles.room}
      onMouseMove={resetHideTimer}
      onMouseEnter={resetHideTimer}
      onMouseDown={resetHideTimer}
      onKeyDown={resetHideTimer}
    >
      <MeetingTopBar
        title={meeting.title}
        meetingCode={meeting.code}
        hostName={hostName}
        isReconnecting={isReconnecting}
        isVisible={effectiveControlsVisible}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        hideSelfView={hideSelfView}
        onToggleHideSelfView={() => setHideSelfView((prev) => !prev)}
        onPopoverOpenChange={setTopPopoverOpen}
      />

      <div className={styles.stage}>
        {waitingNotifications[0] && isLocalHost && (
          <div className={`${styles.waitingToast} ${isParticipantsOpen ? styles.waitingToastWithSidebar : ""}`} role="status" aria-live="polite">
            <span className={styles.waitingToastText}>{waitingNotifications[0].name} entered the waiting room</span>
            <button type="button" className={styles.waitingToastAdmit} onClick={() => void handleWaitingRoomAction("admit", waitingNotifications[0].id)}>
              Admit
            </button>
            <button type="button" className={styles.waitingToastDismiss} onClick={() => setWaitingNotifications((current) => current.slice(1))} aria-label="Dismiss waiting room notification">
              <CloseIcon size={14} />
            </button>
          </div>
        )}
        {media.permissionError && !permissionToastDismissed && (
          <div className={styles.permissionToast} role="status" aria-live="polite">
            <span className={styles.permissionToastText}>
              Please enable access to your microphone and camera for the best experience.
            </span>
            <button
              type="button"
              className={styles.permissionToastRetry}
              onClick={() => {
                setPermissionToastDismissed(false);
                void media.retryMedia();
              }}
              disabled={media.isLoading}
            >
              {media.isLoading ? "Retrying..." : "Retry"}
            </button>
            <button
              type="button"
              className={styles.permissionToastDismiss}
              onClick={() => setPermissionToastDismissed(true)}
              aria-label="Dismiss media permission notice"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        )}

        <VideoGrid
          participants={displayParticipants}
          localParticipantId={localParticipant.id}
          localStream={media.stream}
          remoteStreams={remoteStreams}
          viewMode={viewMode}
          hideSelfView={hideSelfView}
          controlsVisible={effectiveControlsVisible}
          pinnedIds={pinnedIds}
          onTogglePin={handleTogglePin}
        />

        {isInitialConnecting && (
          <div className={styles.joiningOverlay} role="status" aria-live="polite">
            <div className={styles.joiningSpinner} aria-hidden="true" />
            <span className={styles.joiningText}>Joining Meeting...</span>
          </div>
        )}

        {isParticipantsOpen && (
          <ParticipantsSidebar
            meetingCode={meeting.code}
            participants={displayParticipants}
            waitingParticipants={waitingParticipants}
            localParticipantId={localParticipant.id}
            pinnedParticipantIds={pinnedIds}
            isLocalHost={isLocalHost}
            onClose={() => setIsParticipantsOpen(false)}
            onMuteParticipant={handleHostMuteParticipant}
            onAskUnmute={handleHostAskUnmute}
            onAskStartVideo={handleHostAskStartVideo}
            onRemoveParticipant={handleHostRemoveParticipant}
            onMoveToWaitingRoom={handleMoveToWaitingRoom}
            onMakeHost={handleMakeHost}
            onRenameParticipant={handleHostRename}
            onToggleMultiPin={handleToggleMultiPin}
            onTogglePin={handleTogglePin}
            onReportParticipant={(participantId, reason, details) => reportParticipant(meeting.code, localParticipant.id, { target_participant_id: participantId, reason, details })}
            onMuteAll={handleHostMuteAll}
            onAdmitParticipant={(participantId) => void handleWaitingRoomAction("admit", participantId)}
            onDenyParticipant={(participantId) => void handleWaitingRoomAction("deny", participantId)}
            onToggleSelfMic={() => void handleToggleMic()}
            onToggleSelfCamera={() => void handleToggleCamera()}
          />
        )}
      </div>

      <ControlBar
        meetingCode={meeting.code}
        isMuted={media.isMuted}
        isCameraOff={media.isCameraOff}
        isScreenSharing={media.isScreenSharing}
        isParticipantsOpen={isParticipantsOpen}
        participantCount={displayParticipants.length + (isLocalHost ? waitingParticipants.length : 0)}
        isHost={isLocalHost}
        isVisible={effectiveControlsVisible}
        disabled={isInitialConnecting}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        hideSelfView={hideSelfView}
        onToggleHideSelfView={() => setHideSelfView((prev) => !prev)}
        onToggleMic={handleToggleMic}
        onToggleCamera={handleToggleCamera}
        onToggleParticipants={() => setIsParticipantsOpen((o) => !o)}
        onToggleScreenShare={handleToggleScreenShare}
        onMuteAll={handleHostMuteAll}
        onLeaveMeeting={handleLeave}
        onEndMeetingForAll={handleEndForAll}
        onPopoverOpenChange={setBarPopoverOpen}
      />

      {askUnmuteOpen && (
        <div className="modalBackdrop" role="dialog" aria-modal="true" aria-labelledby="unmute-prompt-title">
          <div className="modalDialogDark">
            <div className="modalHeaderDark">
              <h2 id="unmute-prompt-title" className="modalTitle">
                The host would like you to unmute
              </h2>
            </div>
            <div className="modalBody">
              <p className={styles.promptText}>
                You can unmute your microphone now or stay muted.
              </p>
            </div>
            <div className="modalFooterDark">
              <button
                type="button"
                className="btn btnGhostDark"
                onClick={() => setAskUnmuteOpen(false)}
              >
                Stay Muted
              </button>
              <button
                type="button"
                className="btn btnPrimary"
                onClick={handleAcceptUnmute}
              >
                Unmute
              </button>
            </div>
          </div>
        </div>
      )}
      {askStartVideoOpen && (
        <div className="modalBackdrop" role="dialog" aria-modal="true" aria-labelledby="video-prompt-title">
          <div className="modalDialogDark">
            <div className="modalHeaderDark"><h2 id="video-prompt-title" className="modalTitle">The host is asking you to start your video</h2></div>
            <div className="modalBody"><p className={styles.promptText}>Turn on your camera now or keep it off.</p></div>
            <div className="modalFooterDark"><button type="button" className="btn btnGhostDark" onClick={() => setAskStartVideoOpen(false)}>Keep Video Off</button><button type="button" className="btn btnPrimary" onClick={() => void handleAcceptStartVideo()}>Start Video</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
