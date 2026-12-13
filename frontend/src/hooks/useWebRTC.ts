"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  type LocalVideoTrack,
  type RemoteParticipant,
} from "livekit-client";
import { WEBSOCKET_BASE_URL, normalizeParticipant } from "@/lib/api";
import type { Meeting, MeetingChatMessage, MeetingReaction, Participant, WSMessage } from "@/types/meeting";

export interface UseWebRTCOptions {
  meetingCode: string;
  participantId: string | null;
  participantToken: string;
  localStream: MediaStream | null;
  livekitUrl?: string | null;
  livekitToken?: string | null;
  enabled: boolean;
  isMuted: boolean;
  onForceMute?: () => void;
  onForceUnmute?: () => void;
  onForceVideoState?: (isVideoOn: boolean) => void;
  onAskStartVideo?: () => void;
  onHostChanged?: (role: string, hostToken?: string) => void;
  onMovedToWaitingRoom?: () => void;
  onRemoved?: (reason?: string) => void;
  onMeetingEnded?: () => void;
  onPeerLeft?: (participantId: string, displayName?: string) => void;
  onChatMessage?: (message: MeetingChatMessage) => void;
  onChatError?: (code: string, message: string) => void;
  onReaction?: (reaction: MeetingReaction) => void;
  onMeetingSettingsUpdated?: (settings: Partial<Meeting>) => void;
  onChatSettingsUpdated?: (permission: NonNullable<Meeting["chat_permission"]>) => void;
}

export interface UseWebRTCReturn {
  participants: Participant[];
  remoteStreams: Record<string, MediaStream>;
  activeSpeakerIds: string[];
  lastSpokeAt: Record<string, number>;
  isReconnecting: boolean;
  isConnected: boolean;
  setInitialParticipants: (list: Participant[]) => void;
  replaceVideoTrack: (newTrack: MediaStreamTrack | null) => Promise<void>;
  disconnect: () => void;
  sendChatMessage: (body: string, recipientParticipantId: string | null) => boolean;
  sendReaction: (emoji: string) => boolean;
  sendScreenShareState: (isScreenSharing: boolean) => boolean;
}

function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL;
  if (turnUrl) {
    const turnServer: RTCIceServer = { urls: turnUrl };
    if (process.env.NEXT_PUBLIC_TURN_USERNAME) {
      turnServer.username = process.env.NEXT_PUBLIC_TURN_USERNAME;
    }
    if (process.env.NEXT_PUBLIC_TURN_CREDENTIAL) {
      turnServer.credential = process.env.NEXT_PUBLIC_TURN_CREDENTIAL;
    }
    servers.push(turnServer);
  }
  return servers;
}

function buildWsUrl(meetingCode: string, participantId: string): string {
  const base = WEBSOCKET_BASE_URL.replace(/^http/i, (m) =>
    m.toLowerCase() === "https" ? "wss" : "ws"
  );
  return `${base}/ws/meetings/${encodeURIComponent(meetingCode)}?participant_id=${encodeURIComponent(participantId)}`;
}

const CAMERA_VIDEO_ENCODING = {
  maxBitrate: 1_500_000,
  maxFramerate: 30,
} as const;

const SCREEN_SHARE_ENCODING = {
  maxBitrate: 3_000_000,
  maxFramerate: 60,
} as const;

function applyLowLatencyPlayout(receiver?: RTCRtpReceiver | null) {
  if (!receiver) return;
  try {
    if ("playoutDelayHint" in receiver) {
      (receiver as RTCRtpReceiver & { playoutDelayHint?: number }).playoutDelayHint = 0.03;
    }
  } catch {
    // Ignore unsupported playoutDelayHint across browsers
  }
}

async function applyP2PVideoParameters(sender: RTCRtpSender, isScreenShare: boolean) {
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    if (isScreenShare) {
      params.degradationPreference = "maintain-resolution";
      params.encodings[0].maxBitrate = SCREEN_SHARE_ENCODING.maxBitrate;
    } else {
      params.degradationPreference = "maintain-framerate";
      params.encodings[0].maxBitrate = CAMERA_VIDEO_ENCODING.maxBitrate;
    }
    await sender.setParameters(params);
  } catch {
    // Ignore unsupported sender parameter updates across browsers
  }
}

export function useWebRTC({
  meetingCode,
  participantId,
  participantToken,
  localStream,
  livekitUrl,
  livekitToken,
  enabled,
  isMuted,
  onForceMute,
  onForceUnmute,
  onForceVideoState,
  onAskStartVideo,
  onHostChanged,
  onMovedToWaitingRoom,
  onRemoved,
  onMeetingEnded,
  onPeerLeft,
  onChatMessage,
  onChatError,
  onReaction,
  onMeetingSettingsUpdated,
  onChatSettingsUpdated,
}: UseWebRTCOptions): UseWebRTCReturn {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [activeSpeakerIds, setActiveSpeakerIds] = useState<string[]>([]);
  const [lastSpokeAt, setLastSpokeAt] = useState<Record<string, number>>({});
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  const isLiveKitMode = Boolean(livekitUrl && livekitToken);

  const wsRef = useRef<WebSocket | null>(null);
  const roomRef = useRef<Room | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const participantsRef = useRef<Participant[]>(participants);
  participantsRef.current = participants;
  const remoteStreamsRef = useRef<Record<string, MediaStream>>(remoteStreams);
  remoteStreamsRef.current = remoteStreams;
  const activeSpeakerIdsRef = useRef<string[]>(activeSpeakerIds);
  activeSpeakerIdsRef.current = activeSpeakerIds;
  const localStreamRef = useRef<MediaStream | null>(localStream);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const intentionalCloseRef = useRef(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const lkTrackOpQueueRef = useRef<Promise<void>>(Promise.resolve());

  const enqueueLkTrackOp = useCallback((op: () => Promise<void>) => {
    const next = lkTrackOpQueueRef.current.then(op, op);
    lkTrackOpQueueRef.current = next;
    return next;
  }, []);

  // Keep latest callbacks in refs so WS listeners never go stale
  const callbacksRef = useRef({ onForceMute, onForceUnmute, onForceVideoState, onAskStartVideo, onHostChanged, onMovedToWaitingRoom, onRemoved, onMeetingEnded, onPeerLeft, onChatMessage, onChatError, onReaction, onMeetingSettingsUpdated, onChatSettingsUpdated });
  callbacksRef.current = { onForceMute, onForceUnmute, onForceVideoState, onAskStartVideo, onHostChanged, onMovedToWaitingRoom, onRemoved, onMeetingEnded, onPeerLeft, onChatMessage, onChatError, onReaction, onMeetingSettingsUpdated, onChatSettingsUpdated };

  const syncLocalTracksToRoom = useCallback(
    (room: Room, stream: MediaStream | null) =>
      enqueueLkTrackOp(async () => {
        if (!stream || room.state !== ConnectionState.Connected) return;

        const audioTrack = stream.getAudioTracks().find((t) => t.readyState === "live") ?? null;
        const videoTrack = stream.getVideoTracks().find((t) => t.readyState === "live") ?? null;

        const audioPub = Array.from(room.localParticipant.audioTrackPublications.values())[0];
        if (audioTrack) {
          try {
            if (audioPub?.track) {
              if (audioPub.track.mediaStreamTrack !== audioTrack) {
                await audioPub.track.replaceTrack(audioTrack, { userProvidedTrack: true });
              }
            } else {
              await room.localParticipant.publishTrack(audioTrack, {
                source: Track.Source.Microphone,
              });
            }
          } catch {
            // Ignore track publish race during disconnect
          }
        }

        const videoPubs = Array.from(room.localParticipant.videoTrackPublications.values());
        const screenPub = videoPubs.find((p) => p.source === Track.Source.ScreenShare);
        const cameraPub = videoPubs.find((p) => p.source === Track.Source.Camera);
        if (videoTrack) {
          const isScreenShare = videoTrack.contentHint === "detail";
          const targetSource = isScreenShare ? Track.Source.ScreenShare : Track.Source.Camera;
          const targetPub = isScreenShare ? screenPub : cameraPub;
          if (videoPubs.some((p) => p.source === targetSource && p.track?.mediaStreamTrack === videoTrack)) {
            return;
          }
          try {
            if (targetPub?.track) {
              if (targetPub.track.mediaStreamTrack !== videoTrack) {
                await (targetPub.track as LocalVideoTrack).replaceTrack(videoTrack, {
                  userProvidedTrack: true,
                });
              }
            } else if (isScreenShare) {
              await room.localParticipant.publishTrack(videoTrack, {
                source: Track.Source.ScreenShare,
                simulcast: false,
                screenShareEncoding: SCREEN_SHARE_ENCODING,
                degradationPreference: "maintain-resolution",
              });
            } else {
              await room.localParticipant.publishTrack(videoTrack, {
                source: Track.Source.Camera,
                videoEncoding: CAMERA_VIDEO_ENCODING,
                degradationPreference: "maintain-framerate",
              });
            }
          } catch {
            // Ignore track publish race during disconnect
          }
        }
      }),
    [enqueueLkTrackOp]
  );

  const applyLocalAudioMute = useCallback(async () => {
    const muted = isMutedRef.current;
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    peersRef.current.forEach((peer) => {
      peer.getSenders().forEach((sender) => {
        if (sender.track?.kind === "audio") sender.track.enabled = !muted;
      });
    });
    const room = roomRef.current;
    if (room?.state === ConnectionState.Connected) {
      const publication = Array.from(room.localParticipant.audioTrackPublications.values())[0];
      if (publication?.track) {
        try {
          if (muted) await publication.track.mute();
          else await publication.track.unmute();
        } catch {
          // Keep local capture active; the underlying track's enabled state is the fallback.
        }
      }
    }
  }, []);

  useEffect(() => {
    void applyLocalAudioMute();
  }, [applyLocalAudioMute, isMuted]);

  const rebuildRemoteStream = useCallback((participant: RemoteParticipant) => {
    const identity = participant.identity;
    if (!identity) return;

    const screenVideoTracks: MediaStreamTrack[] = [];
    const cameraVideoTracks: MediaStreamTrack[] = [];
    const audioTracks: MediaStreamTrack[] = [];
    participant.trackPublications.forEach((pub) => {
      if (!pub.isSubscribed || !pub.track?.mediaStreamTrack) return;
      applyLowLatencyPlayout(pub.track.receiver);
      const track = pub.track.mediaStreamTrack;
      if (track.kind === "video") {
        if (pub.source === Track.Source.ScreenShare) {
          screenVideoTracks.push(track);
        } else {
          cameraVideoTracks.push(track);
        }
      } else {
        audioTracks.push(track);
      }
    });
    const activeVideoTracks = screenVideoTracks.length > 0 ? screenVideoTracks : cameraVideoTracks;
    const tracks = [...activeVideoTracks, ...audioTracks];

    setRemoteStreams((prev) => {
      if (tracks.length === 0) {
        if (!(identity in prev)) return prev;
        const next = { ...prev };
        delete next[identity];
        return next;
      }
      return {
        ...prev,
        [identity]: new MediaStream(tracks),
      };
    });
  }, []);

  const removeRemoteStream = useCallback((identity: string) => {
    if (!identity) return;
    setRemoteStreams((prev) => {
      if (!(identity in prev)) return prev;
      const next = { ...prev };
      delete next[identity];
      return next;
    });
  }, []);

  // Sync localStream to active LiveKit room or P2P peer connections when stream becomes available
  useEffect(() => {
    localStreamRef.current = localStream;
    if (!localStream) return;

    if (roomRef.current && roomRef.current.state === ConnectionState.Connected) {
      const room = roomRef.current;
      void syncLocalTracksToRoom(room, localStream).then(applyLocalAudioMute);
    }

    peersRef.current.forEach((pc) => {
      const senders = pc.getSenders();
      localStream.getTracks().forEach((track) => {
        const existing = senders.find((s) => s.track?.kind === track.kind);
        if (existing) {
          if (existing.track !== track) {
            existing
              .replaceTrack(track)
              .then(() => {
                if (track.kind === "video") {
                  return applyP2PVideoParameters(existing, track.contentHint === "detail");
                }
              })
              .catch(() => {});
          }
        } else {
          const sender = pc.addTrack(track, localStream);
          if (track.kind === "video") {
            void applyP2PVideoParameters(sender, track.contentHint === "detail");
          }
        }
      });
    });
  }, [localStream, syncLocalTracksToRoom, applyLocalAudioMute]);

  const setInitialParticipants = useCallback((list: Participant[]) => {
    setParticipants((prev) => {
      const prevSharing = new Map(prev.map((p) => [p.id, Boolean(p.is_screen_sharing)]));
      return list.map((p) => {
        const normalized = normalizeParticipant(p);
        return prevSharing.get(normalized.id)
          ? { ...normalized, is_screen_sharing: true }
          : normalized;
      });
    });
  }, []);

  const sendWS = useCallback((msg: Partial<WSMessage>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const sendChatMessage = useCallback((body: string, recipientParticipantId: string | null) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({
      type: "chat-message",
      body,
      recipient_participant_id: recipientParticipantId,
    }));
    return true;
  }, []);

  const sendReaction = useCallback((emoji: string) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: "reaction", emoji }));
    return true;
  }, []);

  const sendScreenShareState = useCallback((isScreenSharing: boolean) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: "screen-share", is_screen_sharing: isScreenSharing }));
    return true;
  }, []);


  const closePeerConnection = useCallback((peerId: string) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      peersRef.current.delete(peerId);
    }
    pendingIceRef.current.delete(peerId);
    setRemoteStreams((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const closeAllConnections = useCallback(() => {
    peersRef.current.forEach((pc) => {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
    });
    peersRef.current.clear();
    pendingIceRef.current.clear();
    setRemoteStreams({});
  }, []);

  const getOrCreatePeerConnection = useCallback(
    (peerId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerId);
      if (existing && existing.signalingState !== "closed") {
        return existing;
      }

      const pc = new RTCPeerConnection({ iceServers: getIceServers() });

      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          const sender = pc.addTrack(track, stream);
          if (track.kind === "video") {
            void applyP2PVideoParameters(sender, track.contentHint === "detail");
          }
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWS({
            type: "ice-candidate",
            target_id: peerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        applyLowLatencyPlayout(event.receiver);
        const [inboundStream] = event.streams;
        if (inboundStream) {
          setRemoteStreams((prev) => ({
            ...prev,
            [peerId]: inboundStream,
          }));
        } else {
          // Fallback: construct stream from single track if streams array is empty
          setRemoteStreams((prev) => {
            const current = prev[peerId] ?? new MediaStream();
            current.addTrack(event.track);
            return { ...prev, [peerId]: current };
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          closePeerConnection(peerId);
        }
      };

      peersRef.current.set(peerId, pc);
      return pc;
    },
    [closePeerConnection, sendWS]
  );

  const flushPendingIce = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(peerId);
    if (!queued || queued.length === 0) return;
    pendingIceRef.current.delete(peerId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidates
      }
    }
  }, []);

  const createAndSendOffer = useCallback(
    async (peerId: string) => {
      const pc = getOrCreatePeerConnection(peerId);
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendWS({
          type: "offer",
          target_id: peerId,
          sdp: pc.localDescription ?? offer,
        });
      } catch {
        // Offer creation failed; peer may have disconnected
      }
    },
    [getOrCreatePeerConnection, sendWS]
  );

  const replaceVideoTrack = useCallback(async (newTrack: MediaStreamTrack | null) => {
    const isScreenShare = newTrack?.contentHint === "detail";
    const room = roomRef.current;
    if (room && room.state === ConnectionState.Connected) {
      await enqueueLkTrackOp(async () => {
        if (room.state !== ConnectionState.Connected) return;
        const videoPubs = Array.from(room.localParticipant.videoTrackPublications.values());
        const screenPub = videoPubs.find((p) => p.source === Track.Source.ScreenShare);
        const cameraPub = videoPubs.find((p) => p.source === Track.Source.Camera);
        try {
          if (isScreenShare && newTrack) {
            if (screenPub?.track) {
              if (screenPub.track.mediaStreamTrack === newTrack) {
                return;
              }
              await (screenPub.track as LocalVideoTrack).replaceTrack(newTrack, {
                userProvidedTrack: true,
              });
            } else {
              await room.localParticipant.publishTrack(newTrack, {
                source: Track.Source.ScreenShare,
                simulcast: false,
                screenShareEncoding: SCREEN_SHARE_ENCODING,
                degradationPreference: "maintain-resolution",
              });
            }
          } else {
            if (screenPub?.track) {
              await room.localParticipant.unpublishTrack(screenPub.track, false);
            }
            if (newTrack) {
              if (cameraPub?.track) {
                if (cameraPub.track.mediaStreamTrack !== newTrack) {
                  await (cameraPub.track as LocalVideoTrack).replaceTrack(newTrack, {
                    userProvidedTrack: true,
                  });
                }
                if (cameraPub.isMuted && newTrack.enabled) {
                  await (cameraPub.track as LocalVideoTrack).unmute();
                }
              } else {
                await room.localParticipant.publishTrack(newTrack, {
                  source: Track.Source.Camera,
                  videoEncoding: CAMERA_VIDEO_ENCODING,
                  degradationPreference: "maintain-framerate",
                });
              }
            } else if (cameraPub?.track) {
              await room.localParticipant.unpublishTrack(cameraPub.track, false);
            }
          }
        } catch {
          // Ignore track replacement errors during disconnect
        }
      });
      return;
    }

    const tasks: Promise<void>[] = [];
    peersRef.current.forEach((pc, peerId) => {
      const videoSender =
        pc.getSenders().find((s) => s.track?.kind === "video") ??
        pc.getTransceivers().find((t) => t.receiver.track?.kind === "video")?.sender;
      if (videoSender) {
        tasks.push(
          videoSender
            .replaceTrack(newTrack)
            .then(() => {
              if (newTrack) {
                return applyP2PVideoParameters(videoSender, isScreenShare);
              }
            })
            .catch(() => {})
        );
      } else if (newTrack && localStreamRef.current) {
        const sender = pc.addTrack(newTrack, localStreamRef.current);
        tasks.push(
          createAndSendOffer(peerId).then(() => applyP2PVideoParameters(sender, isScreenShare))
        );
      }
    });
    await Promise.all(tasks);
  }, [createAndSendOffer, enqueueLkTrackOp]);

  const updateActiveSpeakers = useCallback((nextIds: string[]) => {
    const prev = activeSpeakerIdsRef.current;
    const sameOrder =
      prev.length === nextIds.length &&
      prev.every((id, idx) => id === nextIds[idx]);
    if (sameOrder) return;

    activeSpeakerIdsRef.current = nextIds;
    setActiveSpeakerIds(nextIds);

    if (nextIds.length > 0) {
      const now = Date.now();
      setLastSpokeAt((prevTimes) => {
        const nextTimes = { ...prevTimes };
        nextIds.forEach((id, idx) => {
          nextTimes[id] = now + (nextIds.length - idx);
        });
        return nextTimes;
      });
    }
  }, []);

  const removeSpeaker = useCallback((id: string) => {
    if (activeSpeakerIdsRef.current.includes(id)) {
      const next = activeSpeakerIdsRef.current.filter((speakerId) => speakerId !== id);
      activeSpeakerIdsRef.current = next;
      setActiveSpeakerIds(next);
    }
    setLastSpokeAt((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const disconnect = useCallback(() => {
    intentionalCloseRef.current = true;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current) {
      clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onerror = null;
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    if (roomRef.current) {
      const room = roomRef.current;
      roomRef.current = null;
      room.removeAllListeners();
      void room.disconnect(false);
    }
    closeAllConnections();
    activeSpeakerIdsRef.current = [];
    setActiveSpeakerIds([]);
    setLastSpokeAt({});
    setIsConnected(false);
    setIsReconnecting(false);
  }, [closeAllConnections]);

  useEffect(() => {
    if (!enabled || !participantId || !meetingCode) return;

    // Guard against React StrictMode double-mount orphan sockets
    let disposed = false;
    intentionalCloseRef.current = false;

    const connect = () => {
      if (disposed || intentionalCloseRef.current) return;

      const ws = new WebSocket(buildWsUrl(meetingCode, participantId), ["zoom-participant", participantToken]);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        reconnectAttemptRef.current = 0;
        setIsConnected(true);
        setIsReconnecting(false);

        if (pingTimerRef.current) clearInterval(pingTimerRef.current);
        pingTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
          }
        }, 25000);
      };

      ws.onmessage = async (event) => {
        if (disposed) return;
        let msg: WSMessage;
        try {
          msg = JSON.parse(event.data) as WSMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case "ping": {
            sendWS({ type: "pong" });
            break;
          }
          case "pong": {
            break;
          }
          case "chat-message": {
            if (msg.message && typeof msg.message === "object") {
              callbacksRef.current.onChatMessage?.(msg.message);
            }
            break;
          }
          case "chat-error": {
            callbacksRef.current.onChatError?.(
              msg.code ?? "chat_error",
              typeof msg.message === "string" ? msg.message : "Unable to send chat message."
            );
            break;
          }
          case "reaction": {
            if (msg.id && msg.emoji && msg.sender_participant_id && msg.sender_name) {
              callbacksRef.current.onReaction?.({
                id: msg.id,
                emoji: msg.emoji,
                sender_participant_id: msg.sender_participant_id,
                sender_name: msg.sender_name,
              });
            }
            break;
          }
          case "meeting-settings-updated": {
            callbacksRef.current.onMeetingSettingsUpdated?.({
              waiting_room: msg.waiting_room,
              is_locked: msg.is_locked,
              participants_can_unmute: msg.participants_can_unmute,
              participants_can_start_video: msg.participants_can_start_video,
              participants_can_chat: msg.participants_can_chat,
              participants_can_rename_self: msg.participants_can_rename_self,
            });
            break;
          }
          case "chat-settings-updated": {
            if (msg.chat_permission) callbacksRef.current.onChatSettingsUpdated?.(msg.chat_permission);
            break;
          }
          case "peers": {
            const rawPeers = msg.peers ?? [];
            const screenSharers = new Set<string>(
              Array.isArray(msg.screen_sharers) ? msg.screen_sharers.map(String) : []
            );
            const peerIds: string[] = [];
            const normalizedPeers: Participant[] = [];

            for (const item of rawPeers) {
              if (typeof item === "string") {
                if (item) peerIds.push(item);
              } else if (item && typeof item === "object") {
                const normalized = normalizeParticipant(item);
                if (normalized.id) {
                  peerIds.push(normalized.id);
                  normalizedPeers.push(normalized);
                }
              }
            }

            setParticipants((prev) => {
              // Merge self + existing peers
              const byId = new Map<string, Participant>();
              prev.forEach((p) => {
                if (p.id) {
                  byId.set(p.id, {
                    ...p,
                    is_screen_sharing:
                      p.id === participantId
                        ? p.is_screen_sharing
                        : screenSharers.has(p.id) || Boolean(p.is_screen_sharing),
                  });
                }
              });
              normalizedPeers.forEach((p) => {
                const existing = byId.get(p.id);
                byId.set(p.id, {
                  ...existing,
                  ...p,
                  is_screen_sharing:
                    screenSharers.has(p.id) || Boolean(existing?.is_screen_sharing) || Boolean(p.is_screen_sharing),
                });
              });
              for (const id of peerIds) {
                if (!byId.has(id)) {
                  byId.set(id, normalizeParticipant({ id, is_screen_sharing: screenSharers.has(id) }));
                }
              }
              return Array.from(byId.values());
            });
            // Newly joined peer initiates offers to existing peers in P2P fallback mode
            if (!isLiveKitMode) {
              for (const peerId of peerIds) {
                if (peerId !== participantId) {
                  await createAndSendOffer(peerId);
                }
              }
            }
            break;
          }
          case "peer-joined": {
            const rawJoined =
              msg.participant ?? (msg.participant_id ? { id: msg.participant_id } : null);
            if (rawJoined) {
              const joined = normalizeParticipant(rawJoined);
              const hasExplicitSharing =
                typeof rawJoined === "object" && "is_screen_sharing" in rawJoined;
              if (joined.id) {
                setParticipants((prev) => {
                  const exists = prev.some((p) => p.id === joined.id);
                  return exists
                    ? prev.map((p) =>
                        p.id === joined.id
                          ? {
                              ...p,
                              ...joined,
                              is_screen_sharing: hasExplicitSharing
                                ? joined.is_screen_sharing
                                : p.is_screen_sharing,
                            }
                          : p
                      )
                    : [...prev, joined];
                });
              }
            }
            break;
          }
          case "peer-left": {
            const leftId = msg.participant_id ?? msg.from_id ?? msg.from;
            if (leftId) {
              if (!isLiveKitMode) {
                closePeerConnection(leftId);
              } else {
                removeRemoteStream(leftId);
              }
              removeSpeaker(leftId);
              const leaving = participantsRef.current.find((p) => p.id === leftId);
              const resolvedName =
                typeof msg.display_name === "string" && msg.display_name.trim()
                  ? msg.display_name.trim()
                  : leaving?.name;
              setParticipants((prev) => prev.filter((p) => p.id !== leftId));
              callbacksRef.current.onPeerLeft?.(leftId, resolvedName);
            }
            break;
          }
          case "offer": {
            if (isLiveKitMode) break;
            const fromId = msg.from_id ?? msg.from;
            if (!fromId || !msg.sdp) break;
            const pc = getOrCreatePeerConnection(fromId);
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
              await flushPendingIce(fromId, pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendWS({
                type: "answer",
                target_id: fromId,
                sdp: pc.localDescription ?? answer,
              });
            } catch {
              // Ignore signaling race
            }
            break;
          }
          case "answer": {
            if (isLiveKitMode) break;
            const fromId = msg.from_id ?? msg.from;
            if (!fromId || !msg.sdp) break;
            const pc = peersRef.current.get(fromId);
            if (pc && pc.signalingState !== "closed") {
              try {
                await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
                await flushPendingIce(fromId, pc);
              } catch {
                // Ignore signaling race
              }
            }
            break;
          }
          case "ice-candidate": {
            if (isLiveKitMode) break;
            const fromId = msg.from_id ?? msg.from;
            if (!fromId || !msg.candidate) break;
            const pc = peersRef.current.get(fromId);
            if (pc && pc.remoteDescription) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
              } catch {
                // Ignore invalid ICE candidate
              }
            } else {
              const queue = pendingIceRef.current.get(fromId) ?? [];
              queue.push(msg.candidate);
              pendingIceRef.current.set(fromId, queue);
            }
            break;
          }
          case "participant-updated": {
            if (msg.participant) {
              const updated = normalizeParticipant(msg.participant);
              const hasExplicitSharing =
                typeof msg.participant === "object" && "is_screen_sharing" in msg.participant;
              if (updated.id) {
                if (updated.is_muted && activeSpeakerIdsRef.current.includes(updated.id)) {
                  const next = activeSpeakerIdsRef.current.filter((id) => id !== updated.id);
                  activeSpeakerIdsRef.current = next;
                  setActiveSpeakerIds(next);
                }
                setParticipants((prev) => {
                  const exists = prev.some((p) => p.id === updated.id);
                  return exists
                    ? prev.map((p) =>
                        p.id === updated.id
                          ? {
                              ...p,
                              ...updated,
                              is_screen_sharing: hasExplicitSharing
                                ? updated.is_screen_sharing
                                : p.is_screen_sharing,
                            }
                          : p
                      )
                    : [...prev, updated];
                });
              }
            }
            break;
          }
          case "screen-share": {
            const sharerId = typeof msg.participant_id === "string" ? msg.participant_id : "";
            const isSharing = Boolean(msg.is_screen_sharing);
            if (sharerId) {
              setParticipants((prev) =>
                prev.map((p) =>
                  p.id === sharerId ? { ...p, is_screen_sharing: isSharing } : p
                )
              );
            }
            break;
          }
          case "force-mute": {
            callbacksRef.current.onForceMute?.();
            break;
          }
          case "force-unmute": {
            callbacksRef.current.onForceUnmute?.();
            break;
          }
          case "force-video-state": {
            callbacksRef.current.onForceVideoState?.(Boolean(msg.is_video_on));
            break;
          }
          case "ask-start-video": {
            callbacksRef.current.onAskStartVideo?.();
            break;
          }
          case "host-changed": {
            callbacksRef.current.onHostChanged?.(msg.role ?? "participant", msg.host_token);
            break;
          }
          case "moved-to-waiting-room": {
            callbacksRef.current.onMovedToWaitingRoom?.();
            break;
          }
          case "removed": {
            intentionalCloseRef.current = true;
            disconnect();
            callbacksRef.current.onRemoved?.(msg.reason);
            break;
          }
          case "meeting-ended": {
            intentionalCloseRef.current = true;
            disconnect();
            callbacksRef.current.onMeetingEnded?.();
            break;
          }
        }
      };

      ws.onerror = () => {
        // onclose handles reconnection
      };

      ws.onclose = () => {
        if (pingTimerRef.current) {
          clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        setIsConnected(false);

        if (disposed || intentionalCloseRef.current) return;

        setIsReconnecting(true);
        const attempt = reconnectAttemptRef.current;
        const delayMs = Math.min(1000 * Math.pow(2, attempt), 10000);
        reconnectAttemptRef.current += 1;

        reconnectTimerRef.current = setTimeout(() => {
          connect();
        }, delayMs);
      };
    };

    const connectLiveKit = async (url: string, token: string) => {
      if (disposed || intentionalCloseRef.current) return;

      const room = new Room({
        // VideoTile binds MediaStream via el.srcObject instead of track.attach(),
        // so adaptiveStream/dynacast would see 0 attached elements and pause video tracks.
        adaptiveStream: false,
        dynacast: false,
        stopLocalTrackOnUnpublish: false,
        publishDefaults: {
          videoEncoding: CAMERA_VIDEO_ENCODING,
          screenShareEncoding: SCREEN_SHARE_ENCODING,
          degradationPreference: "maintain-framerate",
          simulcast: true,
          dtx: true,
          red: true,
        },
      });
      roomRef.current = room;

      room.on(RoomEvent.Connected, () => {
        if (disposed) return;
        room.remoteParticipants.forEach((p) => rebuildRemoteStream(p));
      });
      room.on(RoomEvent.ParticipantConnected, (participant) => {
        if (disposed) return;
        rebuildRemoteStream(participant);
      });
      room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
        if (disposed) return;
        applyLowLatencyPlayout(track.receiver);
        rebuildRemoteStream(participant);
      });
      room.on(RoomEvent.TrackUnsubscribed, (_track, _pub, participant) => {
        if (disposed) return;
        rebuildRemoteStream(participant);
      });
      room.on(RoomEvent.ParticipantDisconnected, (participant) => {
        if (disposed) return;
        removeRemoteStream(participant.identity);
        removeSpeaker(participant.identity);
      });
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (disposed) return;
        const ids = speakers.map((s) => s.identity).filter(Boolean);
        updateActiveSpeakers(ids);
      });
      room.on(RoomEvent.Reconnecting, () => {
        if (!disposed) setIsReconnecting(true);
      });
      room.on(RoomEvent.Reconnected, () => {
        if (!disposed) setIsReconnecting(false);
      });
      room.on(RoomEvent.Disconnected, () => {
        if (disposed || intentionalCloseRef.current) return;
        setRemoteStreams({});
        activeSpeakerIdsRef.current = [];
        setActiveSpeakerIds([]);
        setLastSpokeAt({});
      });

      try {
        await room.connect(url, token);
        if (disposed || intentionalCloseRef.current) {
          room.removeAllListeners();
          await room.disconnect(false);
          return;
        }
        room.remoteParticipants.forEach((p) => rebuildRemoteStream(p));
        if (localStreamRef.current) {
          await syncLocalTracksToRoom(room, localStreamRef.current);
          await applyLocalAudioMute();
        }
      } catch {
        // LiveKit connection failure; WS remains active and disconnect() cleans up
      }
    };

    // Defer 0ms so StrictMode's immediate unmount cancels before opening a socket or LiveKit room
    const mountTimer = setTimeout(() => {
      connect();
      if (isLiveKitMode && livekitUrl && livekitToken) {
        void connectLiveKit(livekitUrl, livekitToken);
      }
    }, 0);

    return () => {
      disposed = true;
      clearTimeout(mountTimer);
      disconnect();
    };
  }, [
    enabled,
    meetingCode,
    participantId,
    participantToken,
    isLiveKitMode,
    livekitUrl,
    livekitToken,
    closePeerConnection,
    createAndSendOffer,
    disconnect,
    applyLocalAudioMute,
    flushPendingIce,
    getOrCreatePeerConnection,
    rebuildRemoteStream,
    removeRemoteStream,
    removeSpeaker,
    sendWS,
    syncLocalTracksToRoom,
    updateActiveSpeakers,
  ]);

  // Native WebRTC fallback: lightweight AudioContext + AnalyserNode speech detection
  useEffect(() => {
    if (!enabled || !isConnected || isLiveKitMode || typeof window === "undefined") return;

    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;

    const audioCtx = new AudioContextCtor();
    const analysers = new Map<
      string,
      {
        trackId: string;
        source: MediaStreamAudioSourceNode;
        analyser: AnalyserNode;
        data: Float32Array<ArrayBuffer>;
      }
    >();

    const tick = () => {
      const desired = new Map<string, MediaStreamTrack>();

      if (participantId && localStreamRef.current && !isMutedRef.current) {
        const localAudio = localStreamRef.current
          .getAudioTracks()
          .find((t) => t.readyState === "live" && t.enabled);
        if (localAudio) {
          desired.set(participantId, localAudio);
        }
      }

      for (const [peerId, stream] of Object.entries(remoteStreamsRef.current)) {
        const participant = participantsRef.current.find((p) => p.id === peerId);
        if (participant?.is_muted) continue;
        const remoteAudio = stream
          .getAudioTracks()
          .find((t) => t.readyState === "live" && t.enabled);
        if (remoteAudio) {
          desired.set(peerId, remoteAudio);
        }
      }

      for (const [id, entry] of analysers.entries()) {
        const wanted = desired.get(id);
        if (!wanted || wanted.id !== entry.trackId) {
          entry.source.disconnect();
          analysers.delete(id);
        }
      }

      for (const [id, track] of desired.entries()) {
        if (analysers.has(id)) continue;
        try {
          const singleTrackStream = new MediaStream([track]);
          const source = audioCtx.createMediaStreamSource(singleTrackStream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          analysers.set(id, {
            trackId: track.id,
            source,
            analyser,
            data: new Float32Array(analyser.fftSize),
          });
        } catch {
          // Ignore tracks that cannot be attached to AudioContext
        }
      }

      if (audioCtx.state === "suspended" && analysers.size > 0) {
        void audioCtx.resume().catch(() => undefined);
      }

      const speaking: Array<{ id: string; rms: number }> = [];
      for (const [id, entry] of analysers.entries()) {
        entry.analyser.getFloatTimeDomainData(entry.data);
        let sumSquares = 0;
        for (let i = 0; i < entry.data.length; i += 1) {
          const sample = entry.data[i];
          sumSquares += sample * sample;
        }
        const rms = Math.sqrt(sumSquares / entry.data.length);
        if (rms > 0.02) {
          speaking.push({ id, rms });
        }
      }

      speaking.sort((a, b) => b.rms - a.rms);
      updateActiveSpeakers(speaking.map((s) => s.id));
    };

    const timer = setInterval(tick, 250);

    return () => {
      clearInterval(timer);
      for (const entry of analysers.values()) {
        entry.source.disconnect();
      }
      analysers.clear();
      if (audioCtx.state !== "closed") {
        void audioCtx.close().catch(() => undefined);
      }
    };
  }, [enabled, isConnected, isLiveKitMode, participantId, updateActiveSpeakers]);

  return {
    participants,
    remoteStreams,
    activeSpeakerIds,
    lastSpokeAt,
    isReconnecting,
    isConnected,
    setInitialParticipants,
    replaceVideoTrack,
    disconnect,
    sendChatMessage,
    sendReaction,
    sendScreenShareState,
  };
}
