"use client";

import React, { useMemo, useRef } from "react";
import type { Participant } from "@/types/meeting";
import type { VideoViewMode } from "./MeetingTopBar";
import { VideoTile } from "./VideoTile";
import styles from "./VideoGrid.module.css";

interface VideoGridProps {
  participants: Participant[];
  localParticipantId: string;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  viewMode: VideoViewMode;
  hideSelfView?: boolean;
  controlsVisible: boolean;
  pinnedIds: string[];
  onTogglePin: (participantId: string) => void;
}

function getGridClass(count: number): string {
  if (count <= 1) return styles.grid1;
  if (count === 2) return styles.grid2;
  if (count <= 4) return styles.grid4;
  if (count <= 9) return styles.grid9;
  return styles.gridMany;
}

export function VideoGrid({
  participants,
  localParticipantId,
  localStream,
  remoteStreams,
  viewMode,
  hideSelfView = false,
  controlsVisible,
  pinnedIds,
  onTogglePin,
}: VideoGridProps) {
  const presentationRef = useRef<HTMLDivElement>(null);

  const visibleParticipants = useMemo(
    () =>
      hideSelfView
        ? participants.filter((p) => p.id !== localParticipantId)
        : participants,
    [hideSelfView, participants, localParticipantId]
  );

  const primaryParticipant = useMemo(() => {
    if (visibleParticipants.length === 0) return null;
    if (pinnedIds.length) {
      const pinned = visibleParticipants.find((p) => p.id === pinnedIds[0]);
      if (pinned) return pinned;
    }
    const screenSharer = visibleParticipants.find((p) => p.is_screen_sharing);
    if (screenSharer) return screenSharer;

    const unmutedRemote = visibleParticipants.find(
      (p) => p.id !== localParticipantId && !p.is_muted
    );
    if (unmutedRemote) return unmutedRemote;

    const firstRemote = visibleParticipants.find(
      (p) => p.id !== localParticipantId
    );
    if (firstRemote) return firstRemote;

    return visibleParticipants[0];
  }, [visibleParticipants, pinnedIds, localParticipantId]);

  if (visibleParticipants.length === 0) {
    return (
      <div
        className={`${styles.emptyStage} ${!controlsVisible ? styles.gridImmersed : ""}`}
      >
        <span className={styles.emptyStageText}>Self view is hidden</span>
      </div>
    );
  }

  const screenSharer = visibleParticipants.find((p) => p.is_screen_sharing);

  if ((viewMode === "speaker" || pinnedIds.length > 0 || screenSharer) && primaryParticipant) {
    const stripParticipants = visibleParticipants
      .filter((p) => p.id !== primaryParticipant.id)
      .sort((a, b) => Number(pinnedIds.includes(b.id)) - Number(pinnedIds.includes(a.id)));
    const isPrimaryLocal = primaryParticipant.id === localParticipantId;
    const primaryStream = isPrimaryLocal
      ? localStream
      : remoteStreams[primaryParticipant.id] ?? null;

    return (
      <div
        className={`${styles.speakerLayout} ${!controlsVisible ? styles.speakerLayoutImmersed : ""}`}
        ref={presentationRef}
      >
        {stripParticipants.length > 0 && (
          <div className={styles.speakerStrip} aria-label="Other participants">
            {stripParticipants.map((p, idx) => {
              const key = p.id || `strip-${idx}`;
              const isLocal = p.id === localParticipantId;
              const stream = isLocal ? localStream : remoteStreams[p.id] ?? null;
              return (
                <VideoTile
                  key={key}
                  participant={p}
                  stream={stream}
                  isLocal={isLocal}
                  compact
                  isActiveSpeaker={!p.is_muted}
                  onPin={() => onTogglePin(p.id)}
                  isPinned={pinnedIds.includes(p.id)}
                />
              );
            })}
          </div>
        )}

        <div className={styles.speakerMain}>
          <VideoTile
            participant={primaryParticipant}
            stream={primaryStream}
            isLocal={isPrimaryLocal}
            isActiveSpeaker={!primaryParticipant.is_muted}
            onPin={() => onTogglePin(primaryParticipant.id)}
            isPinned={pinnedIds.includes(primaryParticipant.id)}
            onFullscreen={primaryParticipant.is_screen_sharing ? () => {
              const element = presentationRef.current;
              if (!element) return;
              if (document.fullscreenElement) {
                void document.exitFullscreen().catch(() => undefined);
              } else {
                void element.requestFullscreen().catch(() => undefined);
              }
            } : undefined}
          />
        </div>
      </div>
    );
  }

  const gridClass = getGridClass(visibleParticipants.length);

  return (
    <div
      className={`${styles.grid} ${gridClass} ${!controlsVisible ? styles.gridImmersed : ""}`}
    >
      {visibleParticipants.map((p, idx) => {
        const key = p.id || `participant-${idx}`;
        const isLocal = p.id === localParticipantId;
        const stream = isLocal ? localStream : remoteStreams[p.id] ?? null;
        return (
          <VideoTile
            key={key}
            participant={p}
            stream={stream}
            isLocal={isLocal}
            isActiveSpeaker={!p.is_muted}
            onPin={() => onTogglePin(p.id)}
            isPinned={pinnedIds.includes(p.id)}
          />
        );
      })}
    </div>
  );
}
