"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Participant } from "@/types/meeting";
import { getInitials } from "@/lib/meeting";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/Icons";
import type { VideoViewMode } from "./MeetingTopBar";
import { VideoTile } from "./VideoTile";
import styles from "./VideoGrid.module.css";

interface VideoGridProps {
  participants: Participant[];
  localParticipantId: string;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  activeSpeakerIds?: string[];
  lastSpokeAt?: Record<string, number>;
  viewMode: VideoViewMode;
  hideSelfView?: boolean;
  controlsVisible: boolean;
  pinnedIds: string[];
  onTogglePin: (participantId: string) => void;
  onOpenParticipants?: () => void;
}

const MAX_TILES_PER_PAGE = 12;
const PAGE_SLICE_WITH_OVERFLOW = 11;
const EMPTY_SPEAKER_IDS: string[] = [];
const EMPTY_LAST_SPOKE_AT: Record<string, number> = {};

function getGridClass(count: number): string {
  if (count <= 1) return styles.grid1;
  if (count === 2) return styles.grid2;
  if (count <= 4) return styles.grid4;
  if (count <= 6) return styles.grid6;
  if (count <= 9) return styles.grid9;
  return styles.grid12;
}

export const VideoGrid = React.memo(function VideoGrid({
  participants,
  localParticipantId,
  localStream,
  remoteStreams,
  activeSpeakerIds = EMPTY_SPEAKER_IDS,
  lastSpokeAt = EMPTY_LAST_SPOKE_AT,
  viewMode,
  hideSelfView = false,
  controlsVisible,
  pinnedIds,
  onTogglePin,
  onOpenParticipants,
}: VideoGridProps) {
  const presentationRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);

  const visibleParticipants = useMemo(() => {
    const base = hideSelfView
      ? participants.filter(
          (p) => p.id !== localParticipantId || Boolean(p.is_screen_sharing)
        )
      : participants;

    if (activeSpeakerIds.length === 0 && Object.keys(lastSpokeAt).length === 0) {
      return base;
    }

    const activeRank = new Map<string, number>();
    activeSpeakerIds.forEach((id, idx) => activeRank.set(id, idx));

    const originalIndex = new Map<string, number>();
    base.forEach((p, idx) => originalIndex.set(p.id, idx));

    return [...base].sort((a, b) => {
      const aRank = activeRank.get(a.id);
      const bRank = activeRank.get(b.id);
      if (aRank !== undefined && bRank !== undefined) {
        return aRank - bRank;
      }
      if (aRank !== undefined) return -1;
      if (bRank !== undefined) return 1;

      const aSpoke = lastSpokeAt[a.id] ?? 0;
      const bSpoke = lastSpokeAt[b.id] ?? 0;
      if (aSpoke !== bSpoke) {
        return bSpoke - aSpoke;
      }

      return (originalIndex.get(a.id) ?? 0) - (originalIndex.get(b.id) ?? 0);
    });
  }, [hideSelfView, participants, localParticipantId, activeSpeakerIds, lastSpokeAt]);

  const totalPages =
    visibleParticipants.length <= MAX_TILES_PER_PAGE
      ? 1
      : 1 +
        Math.ceil(
          (visibleParticipants.length - MAX_TILES_PER_PAGE) / PAGE_SLICE_WITH_OVERFLOW
        );
  const safePage = Math.max(0, Math.min(page, totalPages - 1));

  useEffect(() => {
    if (safePage !== page) {
      setPage(safePage);
    }
  }, [safePage, page]);

  const handleFullscreen = useCallback(() => {
    const element = presentationRef.current;
    if (!element) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void element.requestFullscreen().catch(() => undefined);
    }
  }, []);

  const isLastPage = safePage === totalPages - 1;

  const handleOverflowActivate = useCallback(() => {
    if (!isLastPage) {
      setPage((p) => Math.min(totalPages - 1, p + 1));
    } else if (onOpenParticipants) {
      onOpenParticipants();
    }
  }, [isLastPage, totalPages, onOpenParticipants]);

  const primaryParticipant = useMemo(() => {
    if (visibleParticipants.length === 0) return null;
    if (pinnedIds.length) {
      const pinned = visibleParticipants.find((p) => p.id === pinnedIds[0]);
      if (pinned) return pinned;
    }
    const screenSharer = visibleParticipants.find((p) => p.is_screen_sharing);
    if (screenSharer) return screenSharer;

    for (const speakerId of activeSpeakerIds) {
      const active = visibleParticipants.find((p) => p.id === speakerId);
      if (active) return active;
    }

    let latestRemote: Participant | null = null;
    let latestRemoteSpokeAt = 0;
    for (const p of visibleParticipants) {
      if (p.id === localParticipantId) continue;
      const spokeAt = lastSpokeAt[p.id] ?? 0;
      if (spokeAt > latestRemoteSpokeAt) {
        latestRemoteSpokeAt = spokeAt;
        latestRemote = p;
      }
    }
    if (latestRemote) return latestRemote;

    const unmutedRemote = visibleParticipants.find(
      (p) => p.id !== localParticipantId && !p.is_muted
    );
    if (unmutedRemote) return unmutedRemote;

    const firstRemote = visibleParticipants.find(
      (p) => p.id !== localParticipantId
    );
    if (firstRemote) return firstRemote;

    return visibleParticipants[0];
  }, [visibleParticipants, pinnedIds, localParticipantId, activeSpeakerIds, lastSpokeAt]);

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
        {pinnedIds.length === 0 && stripParticipants.length > 0 && (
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
                  isActiveSpeaker={!p.is_muted && activeSpeakerIds.includes(p.id)}
                  onPin={onTogglePin}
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
            isActiveSpeaker={!primaryParticipant.is_muted && activeSpeakerIds.includes(primaryParticipant.id)}
            onPin={onTogglePin}
            isPinned={pinnedIds.includes(primaryParticipant.id)}
            onFullscreen={
              primaryParticipant.is_screen_sharing || pinnedIds.includes(primaryParticipant.id)
                ? handleFullscreen
                : undefined
            }
          />
        </div>
      </div>
    );
  }

  const startIdx = safePage * PAGE_SLICE_WITH_OVERFLOW;
  const sliceCount =
    visibleParticipants.length <= MAX_TILES_PER_PAGE || isLastPage
      ? MAX_TILES_PER_PAGE
      : PAGE_SLICE_WITH_OVERFLOW;
  const pageParticipants = visibleParticipants.slice(startIdx, startIdx + sliceCount);
  const remainingParticipants = visibleParticipants.slice(startIdx + sliceCount);
  const showOverflowTile = remainingParticipants.length > 0;
  const renderedTileCount = pageParticipants.length + (showOverflowTile ? 1 : 0);
  const gridClass = getGridClass(renderedTileCount);

  return (
    <div className={styles.galleryStage}>
      <div
        className={`${styles.grid} ${gridClass} ${!controlsVisible ? styles.gridImmersed : ""}`}
      >
        {pageParticipants.map((p, idx) => {
          const key = p.id || `participant-${startIdx + idx}`;
          const isLocal = p.id === localParticipantId;
          const stream = isLocal ? localStream : remoteStreams[p.id] ?? null;
          return (
            <VideoTile
              key={key}
              participant={p}
              stream={stream}
              isLocal={isLocal}
              isActiveSpeaker={!p.is_muted && activeSpeakerIds.includes(p.id)}
              onPin={onTogglePin}
              isPinned={pinnedIds.includes(p.id)}
            />
          );
        })}

        {showOverflowTile && (
          <div
            role="button"
            tabIndex={0}
            className={styles.overflowTile}
            onClick={(e) => {
              e.stopPropagation();
              handleOverflowActivate();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                handleOverflowActivate();
              }
            }}
            aria-label={`View ${remainingParticipants.length} other participants on next page`}
          >
            <div className={styles.overflowAvatars} aria-hidden="true">
              {remainingParticipants.slice(0, 3).map((p, idx) => (
                <span key={p.id || `overflow-${idx}`} className={styles.overflowAvatar}>
                  {getInitials(p.name)}
                </span>
              ))}
            </div>
            <span className={styles.overflowTitle}>
              +{remainingParticipants.length} Others
            </span>
            <span className={styles.overflowSubtitle}>View next page</span>
            {onOpenParticipants && (
              <button
                type="button"
                className={styles.overflowParticipantsBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenParticipants();
                }}
              >
                Open Participants
              </button>
            )}
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <>
          <button
            type="button"
            className={`${styles.pageNavBtn} ${styles.pageNavPrev}`}
            onClick={(e) => {
              e.stopPropagation();
              setPage((p) => Math.max(0, p - 1));
            }}
            disabled={safePage === 0}
            aria-label="Previous gallery page"
          >
            <ChevronLeftIcon size={18} />
          </button>

          <button
            type="button"
            className={`${styles.pageNavBtn} ${styles.pageNavNext}`}
            onClick={(e) => {
              e.stopPropagation();
              setPage((p) => Math.min(totalPages - 1, p + 1));
            }}
            disabled={safePage >= totalPages - 1}
            aria-label="Next gallery page"
          >
            <ChevronRightIcon size={18} />
          </button>

          <div
            className={`${styles.pagePill} ${!controlsVisible ? styles.pagePillImmersed : ""}`}
            aria-live="polite"
          >
            Page {safePage + 1} / {totalPages}
          </div>
        </>
      )}
    </div>
  );
});
