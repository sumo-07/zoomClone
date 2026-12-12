"use client";

import React from "react";
import type { Participant } from "@/types/meeting";
import { VideoTile } from "./VideoTile";
import styles from "./VideoGrid.module.css";

interface VideoGridProps {
  participants: Participant[];
  localParticipantId: string;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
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
}: VideoGridProps) {
  const gridClass = getGridClass(participants.length);

  return (
    <div className={`${styles.grid} ${gridClass}`}>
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
          />
        );
      })}
    </div>
  );
}
