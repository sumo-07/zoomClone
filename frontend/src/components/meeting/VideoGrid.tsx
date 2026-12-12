"use client";

import React, { useMemo, useState } from "react";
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
  controlsVisible: boolean;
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
  controlsVisible,
}: VideoGridProps) {
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  const primaryParticipant = useMemo(() => {
    if (participants.length === 0) return null;
    if (pinnedId) {
      const pinned = participants.find((p) => p.id === pinnedId);
      if (pinned) return pinned;
    }
    const screenSharer = participants.find((p) => p.is_screen_sharing);
    if (screenSharer) return screenSharer;

    const unmutedRemote = participants.find(
      (p) => p.id !== localParticipantId && !p.is_muted
    );
    if (unmutedRemote) return unmutedRemote;

    const firstRemote = participants.find((p) => p.id !== localParticipantId);
    if (firstRemote) return firstRemote;

    return participants[0];
  }, [participants, pinnedId, localParticipantId]);

  if (viewMode === "speaker" && primaryParticipant) {
    const stripParticipants = participants.filter(
      (p) => p.id !== primaryParticipant.id
    );
    const isPrimaryLocal = primaryParticipant.id === localParticipantId;
    const primaryStream = isPrimaryLocal
      ? localStream
      : remoteStreams[primaryParticipant.id] ?? null;

    return (
      <div
        className={`${styles.speakerLayout} ${!controlsVisible ? styles.speakerLayoutImmersed : ""}`}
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
                  onSelect={() => setPinnedId(p.id)}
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
          />
        </div>
      </div>
    );
  }

  const gridClass = getGridClass(participants.length);

  return (
    <div
      className={`${styles.grid} ${gridClass} ${!controlsVisible ? styles.gridImmersed : ""}`}
    >
      {participants.map((p, idx) => {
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
          />
        );
      })}
    </div>
  );
}
