"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useWebRTC } from "@/hooks/useWebRTC";
import { endMeeting, getMeetingChatHistory, getWaitingRoom, leaveMeeting, updateControls } from "@/lib/api";
import type { UseMediaStreamReturn } from "@/hooks/useMediaStream";
import type { ControlPayload, Meeting, MeetingChatMessage, MeetingReaction, Participant } from "@/types/meeting";
import { ControlBar } from "./ControlBar";
import { MeetingTopBar, type VideoViewMode } from "./MeetingTopBar";
import { ParticipantsSidebar } from "./ParticipantsSidebar";
import { MeetingChatPanel } from "./MeetingChatPanel";
import { FloatingReactions } from "./FloatingReactions";
import { VideoGrid } from "./VideoGrid";
import {
  CloseIcon,
  ExitMinimizeIcon,
  MicOffIcon,
  MicOnIcon,
  ShareScreenIcon,
  VideoOffIcon,
  VideoOnIcon,
} from "@/components/Icons";
import { getInitials } from "@/lib/meeting";
import styles from "./MeetingRoom.module.css";

interface MeetingRoomProps {
  meeting: Meeting;
  localParticipant: Participant;
  initialParticipants: Participant[];
  livekitUrl?: string | null;
  livekitToken?: string | null;
  participantToken: string;
  media: UseMediaStreamReturn;
  isMinimized?: boolean;
  onRestore?: () => void;
  onSessionEnded?: () => void;
  onMovedToWaitingRoom: () => void;
}

export function MeetingRoom({
  meeting,
  localParticipant,
  initialParticipants,
  livekitUrl,
  livekitToken,
  participantToken,
  media,
  isMinimized = false,
  onRestore,
  onSessionEnded,
  onMovedToWaitingRoom,
}: MeetingRoomProps) {
  const router = useRouter();
  const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatTargetForOpen, setChatTargetForOpen] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<MeetingChatMessage[]>([]);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [chatLoadError, setChatLoadError] = useState<string | null>(null);
  const [chatPermission, setChatPermission] = useState<NonNullable<Meeting["chat_permission"]>>(
    meeting.chat_permission ?? "everyone_publicly_and_privately",
  );
  const [chatHistoryOffset, setChatHistoryOffset] = useState(0);
  const [hasMoreChatHistory, setHasMoreChatHistory] = useState(false);
  const [isLoadingOlderChat, setIsLoadingOlderChat] = useState(false);
  const [activeReactions, setActiveReactions] = useState<Array<MeetingReaction & { position: number }>>([]);
  const [askStartVideoOpen, setAskStartVideoOpen] = useState(false);
  const [isLocalHost, setIsLocalHost] = useState(localParticipant.is_host);
  const [meetingSettings, setMeetingSettings] = useState(() => ({
    waitingRoom: Boolean(meeting.waiting_room),
    locked: Boolean(meeting.is_locked),
    participantsCanUnmute: meeting.participants_can_unmute !== false,
    participantsCanStartVideo: meeting.participants_can_start_video !== false,
    participantsCanChat: meeting.participants_can_chat !== false,
    participantsCanRenameSelf: meeting.participants_can_rename_self !== false,
  }));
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
  const [leaveNotification, setLeaveNotification] = useState<{ id: string; name: string } | null>(null);
  const seenWaitingIdsRef = useRef<Set<string> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipAudioRef = useRef<HTMLAudioElement | null>(null);
  const chatPopoutChannelRef = useRef<BroadcastChannel | null>(null);
  const reactionTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const reactionPositionRef = useRef(0);
  const chatOpenRef = useRef(false);
  chatOpenRef.current = isChatOpen;

  const updateMeetingControls = useCallback((payload: ControlPayload) =>
    updateControls(meeting.code, localParticipant.id, payload, participantToken),
  [localParticipant.id, meeting.code, participantToken]);

  const mergeChatMessages = useCallback((messages: MeetingChatMessage[]) => {
    setChatMessages((current) => {
      const byId = new Map(current.map((message) => [message.id, message]));
      messages.forEach((message) => byId.set(message.id, message));
      return Array.from(byId.values()).sort(
        (left, right) => Date.parse(left.created_at) - Date.parse(right.created_at),
      );
    });
  }, []);

  const handleChatMessage = useCallback((message: MeetingChatMessage) => {
    mergeChatMessages([message]);
    if (!chatOpenRef.current) setChatUnreadCount((count) => count + 1);
  }, [mergeChatMessages]);

  const handleChatError = useCallback((_code: string, message: string) => {
    setChatLoadError(message);
  }, []);

  const handleReaction = useCallback((reaction: MeetingReaction) => {
    const positionedReaction = { ...reaction, position: reactionPositionRef.current++ % 6 };
    setActiveReactions((current) => [...current.slice(-19), positionedReaction]);
    const timer = setTimeout(() => {
      setActiveReactions((current) => current.filter((item) => item.id !== reaction.id));
      reactionTimersRef.current.delete(reaction.id);
    }, 3000);
    reactionTimersRef.current.set(reaction.id, timer);
  }, []);

  const handleMeetingSettingsUpdated = useCallback((settings: Partial<Meeting>) => {
    setMeetingSettings((current) => ({
      waitingRoom: settings.waiting_room ?? current.waitingRoom,
      locked: settings.is_locked ?? current.locked,
      participantsCanUnmute: settings.participants_can_unmute ?? current.participantsCanUnmute,
      participantsCanStartVideo: settings.participants_can_start_video ?? current.participantsCanStartVideo,
      participantsCanChat: settings.participants_can_chat ?? current.participantsCanChat,
      participantsCanRenameSelf: settings.participants_can_rename_self ?? current.participantsCanRenameSelf,
    }));
  }, []);

  const handleChatSettingsUpdated = useCallback((permission: NonNullable<Meeting["chat_permission"]>) => {
    setChatPermission(permission);
  }, []);

  const handleForceMute = useCallback(() => {
    media.setMutedState(true);
  }, [media]);

  const handleForceUnmute = useCallback(() => {
    media.setMutedState(false);
  }, [media]);

  const handleForceVideoState = useCallback((isVideoOn: boolean) => {
    media.setCameraOff(!isVideoOn);
  }, [media]);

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

  const dismissLeaveNotification = useCallback(() => {
    if (leaveToastTimerRef.current) {
      clearTimeout(leaveToastTimerRef.current);
      leaveToastTimerRef.current = null;
    }
    setLeaveNotification(null);
  }, []);

  const handlePeerLeft = useCallback(
    (leftParticipantId: string, displayName?: string) => {
      if (!isLocalHost || leftParticipantId === localParticipant.id) return;
      const name = displayName?.trim() || "A participant";
      if (leaveToastTimerRef.current) {
        clearTimeout(leaveToastTimerRef.current);
      }
      setLeaveNotification({ id: leftParticipantId, name });
      leaveToastTimerRef.current = setTimeout(() => {
        setLeaveNotification(null);
        leaveToastTimerRef.current = null;
      }, 4000);
    },
    [isLocalHost, localParticipant.id]
  );

  const {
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
  } = useWebRTC({
    meetingCode: meeting.code,
    participantId: localParticipant.id,
    participantToken,
    localStream: media.stream,
    livekitUrl,
    livekitToken,
    enabled: !terminationNotice,
    isMuted: media.isMuted,
    onForceMute: handleForceMute,
    onForceUnmute: handleForceUnmute,
    onForceVideoState: handleForceVideoState,
    onAskStartVideo: handleAskStartVideo,
    onHostChanged: handleHostChanged,
    onMovedToWaitingRoom,
    onRemoved: handleRemoved,
    onMeetingEnded: handleMeetingEnded,
    onPeerLeft: handlePeerLeft,
    onChatMessage: handleChatMessage,
    onChatError: handleChatError,
    onReaction: handleReaction,
    onMeetingSettingsUpdated: handleMeetingSettingsUpdated,
    onChatSettingsUpdated: handleChatSettingsUpdated,
  });

  useEffect(() => () => {
    reactionTimersRef.current.forEach((timer) => clearTimeout(timer));
    reactionTimersRef.current.clear();
    if (leaveToastTimerRef.current) {
      clearTimeout(leaveToastTimerRef.current);
      leaveToastTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isChatOpen || !isConnected) return;
    let cancelled = false;
    setChatLoadError(null);
    void getMeetingChatHistory(meeting.code, localParticipant.id, 50, 0, participantToken).then((response) => {
      if (!cancelled) {
        mergeChatMessages(response.messages);
        setChatHistoryOffset(response.offset + response.messages.length);
        setHasMoreChatHistory(response.has_more);
      }
    }).catch((error: unknown) => {
      if (!cancelled) setChatLoadError(error instanceof Error ? error.message : "Unable to load meeting chat.");
    });
    return () => { cancelled = true; };
  }, [isChatOpen, isConnected, localParticipant.id, meeting.code, mergeChatMessages, participantToken]);

  useEffect(() => {
    if (isChatOpen) setChatUnreadCount(0);
  }, [isChatOpen]);

  const handlePopOutChat = () => {
    if (typeof BroadcastChannel === "undefined") {
      setChatLoadError("This browser does not support a shared chat pop-out.");
      return;
    }
    if (chatPopoutChannelRef.current) {
      window.open("/meeting-chat-popout?channel=" + encodeURIComponent(chatPopoutChannelRef.current.name), "zoom-meeting-chat", "popup,width=420,height=720");
      return;
    }
    const channelId = `zoom-meeting-chat-${crypto.randomUUID()}`;
    const channel = new BroadcastChannel(channelId);
    chatPopoutChannelRef.current = channel;
    channel.onmessage = (event: MessageEvent<{ type?: string; body?: string; recipientId?: string | null; permission?: NonNullable<Meeting["chat_permission"]> }>) => {
      if (event.data?.type === "ready") {
        channel.postMessage({ type: "state", payload: {
          meetingTitle: meeting.title,
          meetingCode: meeting.code,
          messages: chatMessages,
          participants: displayParticipants,
          localParticipantId: localParticipant.id,
          localParticipantName: localParticipant.name,
          isConnected,
          canChat: isLocalHost || meetingSettings.participantsCanChat,
          isHost: isLocalHost,
          chatPermission,
          loadError: chatLoadError,
        } });
      } else if (event.data?.type === "send" && typeof event.data.body === "string") {
        if (!sendChatMessage(event.data.body, event.data.recipientId ?? null)) {
          setChatLoadError("Reconnecting to the meeting. Try sending again shortly.");
        }
      } else if (event.data?.type === "retry-history") {
        void getMeetingChatHistory(meeting.code, localParticipant.id, 50, 0, participantToken).then((response) => {
          mergeChatMessages(response.messages);
          setChatLoadError(null);
        }).catch((error: unknown) => {
          setChatLoadError(error instanceof Error ? error.message : "Unable to load meeting chat.");
        });
      } else if (event.data?.type === "chat-settings" && event.data.permission) {
        void handleChatPermissionChange(event.data.permission);
      } else if (event.data?.type === "popout-close") {
        channel.close();
        chatPopoutChannelRef.current = null;
      }
    };
    setIsChatOpen(true);
    const popup = window.open(`/meeting-chat-popout?channel=${encodeURIComponent(channelId)}`, "zoom-meeting-chat", "popup,width=420,height=720");
    if (!popup) {
      channel.close();
      chatPopoutChannelRef.current = null;
      setChatLoadError("The browser blocked the chat pop-out window. Allow pop-ups and try again.");
    }
  };

  useEffect(() => () => {
    chatPopoutChannelRef.current?.close();
    chatPopoutChannelRef.current = null;
  }, []);

  useEffect(() => {
    setInitialParticipants(initialParticipants);
  }, [initialParticipants, setInitialParticipants]);

  useEffect(() => {
    if (isConnected) {
      setHasConnectedOnce(true);
    }
  }, [isConnected]);

  const prevScreenSharingRef = useRef(false);
  useEffect(() => {
    if (!isConnected) {
      prevScreenSharingRef.current = false;
      return;
    }
    if (media.isScreenSharing !== prevScreenSharingRef.current) {
      prevScreenSharingRef.current = media.isScreenSharing;
      sendScreenShareState(media.isScreenSharing);
    }
  }, [isConnected, media.isScreenSharing, sendScreenShareState]);

  useEffect(() => {
    if (media.permissionError) {
      setPermissionToastDismissed(false);
    }
  }, [media.permissionError]);

  const refreshWaitingParticipants = useCallback(async () => {
    if (!isLocalHost) return;
    try {
      const nextWaiting = await getWaitingRoom(meeting.code, localParticipant.id, participantToken);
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
  }, [isLocalHost, localParticipant.id, meeting.code, participantToken]);

  useEffect(() => {
    if (!isLocalHost) return;
    void refreshWaitingParticipants();
    const timer = window.setInterval(() => void refreshWaitingParticipants(), 2500);
    return () => window.clearInterval(timer);
  }, [isLocalHost, refreshWaitingParticipants]);

  const handleWaitingRoomAction = useCallback(async (action: "admit" | "deny", participantId: string) => {
    setWaitingNotifications((current) => current.filter((participant) => participant.id !== participantId));
    await updateMeetingControls({
      action,
      target_participant_id: participantId,
    });
    await refreshWaitingParticipants();
  }, [refreshWaitingParticipants, updateMeetingControls]);

  const isInitialConnecting = !hasConnectedOnce && !isConnected;

  // Keep local participant's live media state reflected immediately in the grid/sidebar
  const displayParticipants = useMemo(() => {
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
    return hasLocal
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
  }, [
    participants,
    localParticipant,
    media.isMuted,
    media.isCameraOff,
    media.isScreenSharing,
    isLocalHost,
  ]);

  const chatParticipantsDependency = JSON.stringify(displayParticipants);
  useEffect(() => {
    const channel = chatPopoutChannelRef.current;
    if (!channel) return;
    channel.postMessage({ type: "state", payload: {
      meetingTitle: meeting.title,
      meetingCode: meeting.code,
      messages: chatMessages,
      participants: JSON.parse(chatParticipantsDependency) as Participant[],
      localParticipantId: localParticipant.id,
      localParticipantName: localParticipant.name,
      isConnected,
      canChat: isLocalHost || meetingSettings.participantsCanChat,
      isHost: isLocalHost,
      chatPermission,
      loadError: chatLoadError,
    } });
  }, [meeting.title, meeting.code, chatMessages, chatParticipantsDependency, localParticipant.id, localParticipant.name, isConnected, isLocalHost, meetingSettings.participantsCanChat, chatPermission, chatLoadError]);

  const handleToggleMic = async () => {
    if (!isLocalHost && media.isMuted && !meetingSettings.participantsCanUnmute) return;
    if (!media.hasAudioTrack) {
      if (!(await media.enableMicrophone())) return;
      try {
        await updateMeetingControls({ action: "toggle_mute" });
      } catch {
        // Non-fatal; the WebSocket state will reconcile it.
      }
      return;
    }
    media.toggleMic();
    try {
      await updateMeetingControls({
        action: "toggle_mute",
      });
    } catch {
      // Non-fatal; WS sync or next action will reconcile
    }
  };

  const handleToggleCamera = async () => {
    if (!isLocalHost && media.isCameraOff && !meetingSettings.participantsCanStartVideo) return;
    if (!media.hasVideoTrack) {
      if (!(await media.enableCamera())) return;
      try {
        await updateMeetingControls({ action: "toggle_video" });
      } catch {
        // Non-fatal.
      }
      return;
    }
    media.toggleCamera();
    try {
      await updateMeetingControls({
        action: "toggle_video",
      });
    } catch {
      // Non-fatal
    }
  };

  const handleMeetingSettingChange = async (
    action: "set_waiting_room" | "set_meeting_lock" | "set_participant_permission",
    enabled: boolean,
    permissionKey?: "unmute_self" | "start_video" | "chat" | "rename_self",
  ) => {
    try {
      await updateMeetingControls({
        action,
        enabled,
        ...(permissionKey ? { permission_key: permissionKey } : {}),
      });
      setMeetingSettings((current) => {
        if (action === "set_waiting_room") return { ...current, waitingRoom: enabled };
        if (action === "set_meeting_lock") return { ...current, locked: enabled };
        const setting = {
          unmute_self: "participantsCanUnmute",
          start_video: "participantsCanStartVideo",
          chat: "participantsCanChat",
          rename_self: "participantsCanRenameSelf",
        }[permissionKey ?? "chat"];
        return { ...current, [setting]: enabled };
      });
      if (action === "set_waiting_room" && !enabled) await refreshWaitingParticipants();
    } catch (error) {
      setChatLoadError(error instanceof Error ? error.message : "Unable to update meeting settings.");
    }
  };

  const handleChatPermissionChange = async (permission: NonNullable<Meeting["chat_permission"]>) => {
    try {
      await updateMeetingControls({ action: "set_chat_permission", chat_permission: permission });
      setChatPermission(permission);
      setChatLoadError(null);
    } catch (reason) {
      setChatLoadError(reason instanceof Error ? reason.message : "Unable to update chat settings.");
    }
  };

  const handleTurnAllParticipantPermissionsOff = async () => {
    for (const key of ["unmute_self", "start_video", "chat", "rename_self"] as const) {
      await handleMeetingSettingChange("set_participant_permission", false, key);
    }
  };

  const handleToggleScreenShare = async () => {
    if (media.isScreenSharing) {
      media.stopScreenShare((track) => {
        replaceVideoTrack(track);
      });
      return;
    }

    const started = await media.startScreenShare((track) => {
      replaceVideoTrack(track);
    });
    if (!started) {
      setPermissionToastDismissed(false);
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
      await updateMeetingControls({ action: "toggle_video" });
    } catch {
      // The live room state will reconcile this request.
    }
  };

  const handleHostToggleParticipantMic = async (targetId: string) => {
    try {
      await updateMeetingControls({
        action: "toggle_mute",
        target_participant_id: targetId,
      });
    } catch {
      // Ignore
    }
  };

  const handleHostToggleParticipantCamera = async (targetId: string) => {
    try {
      await updateMeetingControls({
        action: "toggle_video",
        target_participant_id: targetId,
      });
    } catch {
      // Ignore
    }
  };

  const handleHostAskStartVideo = async (targetId: string) => {
    await updateMeetingControls({
      action: "ask_start_video",
      target_participant_id: targetId,
    }).catch(() => undefined);
  };

  const handleHostRename = async (targetId: string, name: string) => {
    await updateMeetingControls({
      action: "rename",
      target_participant_id: targetId,
      display_name: name,
    }).catch(() => undefined);
  };

  const handleMakeHost = async (targetId: string) => {
    await updateMeetingControls({
      action: "make_host",
      target_participant_id: targetId,
    }).catch(() => undefined);
  };

  const handleMoveToWaitingRoom = async (targetId: string) => {
    setMeetingSettings((prev) => ({ ...prev, waitingRoom: true }));
    await updateMeetingControls({
      action: "put_in_waiting_room",
      target_participant_id: targetId,
    }).catch(() => undefined);
    await refreshWaitingParticipants();
  };

  const handleToggleMultiPin = async (targetId: string) => {
    await updateMeetingControls({
      action: "allow_multi_pin",
      target_participant_id: targetId,
    }).catch(() => undefined);
  };

  const handleTogglePin = useCallback((participantId: string) => {
    setPinnedIds((current) => {
      if (current.includes(participantId)) return current.filter((id) => id !== participantId);
      return isLocalHost || Boolean(displayParticipants.find((p) => p.id === localParticipant.id)?.allow_multi_pin)
        ? [...current, participantId]
        : [participantId];
    });
  }, [isLocalHost, displayParticipants, localParticipant.id]);

  const handleOpenParticipants = useCallback(() => {
    setIsParticipantsOpen(true);
  }, []);


  const handleHostRemoveParticipant = async (targetId: string) => {
    try {
      await updateMeetingControls({
        action: "remove",
        target_participant_id: targetId,
      });
    } catch {
      // Ignore
    }
  };

  const handleHostMuteAll = async () => {
    try {
      await updateMeetingControls({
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
      await leaveMeeting(meeting.code, localParticipant.id, participantToken);
    } catch {
      // Proceed to dashboard regardless
    }
    onSessionEnded?.();
    router.push("/");
  };

  const handleEndForAll = async () => {
    try {
      await endMeeting(meeting.code, localParticipant.id, participantToken);
    } catch {
      // Proceed to dashboard
    }
    disconnect();
    media.stopAllTracks();
    onSessionEnded?.();
    router.push("/");
  };

  const keepControlsOpen =
    isParticipantsOpen ||
    isChatOpen ||
    topPopoverOpen ||
    barPopoverOpen ||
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

  useEffect(() => {
    if (terminationNotice && isMinimized) {
      onRestore?.();
    }
  }, [terminationNotice, isMinimized, onRestore]);

  const pipParticipant = useMemo(() => {
    const screenSharer = displayParticipants.find((p) => p.is_screen_sharing);
    if (screenSharer) return screenSharer;

    const remotes = displayParticipants.filter((p) => p.id !== localParticipant.id);
    if (remotes.length > 0) {
      for (const speakerId of activeSpeakerIds) {
        const speakingRemote = remotes.find((p) => p.id === speakerId);
        if (speakingRemote) return speakingRemote;
      }
      let latestRemote: Participant | null = null;
      let latestSpoke = 0;
      for (const remote of remotes) {
        const ts = lastSpokeAt[remote.id] ?? 0;
        if (ts > latestSpoke) {
          latestSpoke = ts;
          latestRemote = remote;
        }
      }
      if (latestRemote) return latestRemote;

      const unmutedRemote = remotes.find((p) => !p.is_muted);
      if (unmutedRemote) return unmutedRemote;
      return remotes[0];
    }

    return displayParticipants.find((p) => p.id === localParticipant.id) ?? localParticipant;
  }, [displayParticipants, localParticipant, activeSpeakerIds, lastSpokeAt]);

  const pipStream =
    pipParticipant.id === localParticipant.id
      ? media.stream
      : (remoteStreams[pipParticipant.id] ?? null);
  const isPipLocal = pipParticipant.id === localParticipant.id;

  const hasPipVideoTrack = Boolean(
    pipStream && pipStream.getVideoTracks().some((t) => t.readyState === "live")
  );
  const showPipVideo =
    hasPipVideoTrack &&
    (!pipParticipant.is_camera_off || Boolean(pipParticipant.is_screen_sharing));

  useEffect(() => {
    const el = pipVideoRef.current;
    if (isMinimized && el && pipStream && el.srcObject !== pipStream) {
      el.srcObject = pipStream;
    }
  }, [isMinimized, pipStream, showPipVideo]);

  useEffect(() => {
    const el = pipAudioRef.current;
    if (isMinimized && !isPipLocal && el && pipStream && el.srcObject !== pipStream) {
      el.srcObject = pipStream;
    }
  }, [isMinimized, isPipLocal, pipStream]);

  const activeScreenSharer = useMemo(
    () => displayParticipants.find((p) => p.is_screen_sharing) ?? null,
    [displayParticipants]
  );

  if (terminationNotice) {
    return (
      <div className={styles.endedCard}>
        <div className={styles.endedBox}>
          <h1 className={styles.endedTitle}>Meeting Ended</h1>
          <p className={styles.endedDesc}>{terminationNotice}</p>
          <button
            type="button"
            className="btn btnPrimary"
            onClick={() => {
              onSessionEnded?.();
              router.push("/");
            }}
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

  if (isMinimized) {
    const pipVideoClass = [
      styles.pipVideo,
      isPipLocal && !pipParticipant.is_screen_sharing ? styles.pipVideoMirrored : "",
      pipParticipant.is_screen_sharing ? styles.pipVideoContain : "",
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <div className={styles.pipRoot} aria-label="Minimized meeting window">
        {showPipVideo ? (
          <video
            ref={pipVideoRef}
            className={pipVideoClass}
            autoPlay
            muted
            playsInline
          />
        ) : (
          <div className={styles.pipAvatarWrap}>
            <span className={styles.pipAvatar}>{getInitials(pipParticipant.name)}</span>
          </div>
        )}

        {!isPipLocal && pipStream && (
          <audio
            ref={pipAudioRef}
            autoPlay
            playsInline
            muted={pipParticipant.is_muted}
          />
        )}

        <button
          type="button"
          className={styles.pipExitBtn}
          onClick={() => onRestore?.()}
          aria-label="Exit Minimize"
          title="Exit Minimize"
        >
          <ExitMinimizeIcon size={15} />
        </button>

        <div className={styles.pipNamePill}>
          {pipParticipant.is_muted && (
            <MicOffIcon size={10} className={styles.pipMuteIcon} />
          )}
          <span className={styles.pipNameText}>{pipParticipant.name}</span>
        </div>

        <div className={styles.pipControlsBar}>
          <button
            type="button"
            className={`${styles.pipControlBtn} ${media.isMuted ? styles.pipControlBtnOff : ""}`}
            onClick={() => void handleToggleMic()}
            aria-label={media.isMuted ? "Unmute" : "Mute"}
            title={media.isMuted ? "Unmute" : "Mute"}
          >
            {media.isMuted ? <MicOffIcon size={18} /> : <MicOnIcon size={18} />}
          </button>
          <button
            type="button"
            className={`${styles.pipControlBtn} ${media.isCameraOff ? styles.pipControlBtnOff : ""}`}
            onClick={() => void handleToggleCamera()}
            aria-label={media.isCameraOff ? "Start Video" : "Stop Video"}
            title={media.isCameraOff ? "Start Video" : "Stop Video"}
          >
            {media.isCameraOff ? <VideoOffIcon size={18} /> : <VideoOnIcon size={18} />}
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
      onTouchStart={resetHideTimer}
      onPointerDown={resetHideTimer}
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
        <FloatingReactions reactions={activeReactions} />
        {leaveNotification && isLocalHost && (
          <div
            className={`${styles.leaveToast} ${isParticipantsOpen || isChatOpen ? styles.leaveToastWithSidebar : ""}`}
            role="status"
            aria-live="polite"
          >
            <span className={styles.leaveToastText}>
              {leaveNotification.name} left the meeting
            </span>
            <button
              type="button"
              className={styles.leaveToastDismiss}
              onClick={dismissLeaveNotification}
              aria-label="Dismiss participant left notification"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        )}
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
              {media.permissionError.toLowerCase().includes("screen sharing")
                ? media.permissionError
                : "Please enable access to your microphone and camera for the best experience."}
            </span>
            {!media.permissionError.toLowerCase().includes("screen sharing") && (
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
            )}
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

        {activeScreenSharer && (
          <div
            className={`${styles.screenShareBanner} ${
              activeScreenSharer.id === localParticipant.id ? styles.screenShareBannerSelf : ""
            } ${!effectiveControlsVisible ? styles.screenShareBannerImmersed : ""}`}
            role="status"
            aria-live="polite"
          >
            <ShareScreenIcon size={15} className={styles.screenShareIcon} />
            <span className={styles.screenShareText}>
              {activeScreenSharer.id === localParticipant.id
                ? "You are screen sharing"
                : `${activeScreenSharer.name} is sharing their screen`}
            </span>
            {activeScreenSharer.id === localParticipant.id && (
              <button
                type="button"
                className={styles.screenShareStopBtn}
                onClick={() => void handleToggleScreenShare()}
              >
                Stop Share
              </button>
            )}
          </div>
        )}

        <VideoGrid
          participants={displayParticipants}
          localParticipantId={localParticipant.id}
          localStream={media.stream}
          remoteStreams={remoteStreams}
          activeSpeakerIds={activeSpeakerIds}
          lastSpokeAt={lastSpokeAt}
          viewMode={viewMode}
          hideSelfView={hideSelfView}
          controlsVisible={effectiveControlsVisible}
          pinnedIds={pinnedIds}
          onTogglePin={handleTogglePin}
          onOpenParticipants={handleOpenParticipants}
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
            canUnmuteSelf={meetingSettings.participantsCanUnmute}
            canStartVideo={meetingSettings.participantsCanStartVideo}
            canRenameSelf={meetingSettings.participantsCanRenameSelf}
            onClose={() => setIsParticipantsOpen(false)}
            onToggleParticipantMic={handleHostToggleParticipantMic}
            onToggleParticipantCamera={handleHostToggleParticipantCamera}
            onAskStartVideo={handleHostAskStartVideo}
            onRemoveParticipant={handleHostRemoveParticipant}
            onMoveToWaitingRoom={handleMoveToWaitingRoom}
            onMakeHost={handleMakeHost}
            onRenameParticipant={handleHostRename}
            onToggleMultiPin={handleToggleMultiPin}
            onTogglePin={handleTogglePin}
            onOpenPrivateChat={(participantId) => {
              setChatTargetForOpen(participantId);
              setIsChatOpen(true);
            }}
            onMuteAll={handleHostMuteAll}
            onAdmitParticipant={(participantId) => void handleWaitingRoomAction("admit", participantId)}
            onDenyParticipant={(participantId) => void handleWaitingRoomAction("deny", participantId)}
            onToggleSelfMic={() => void handleToggleMic()}
            onToggleSelfCamera={() => void handleToggleCamera()}
          />
        )}

        {isChatOpen && (
          <MeetingChatPanel
            meetingTitle={meeting.title}
            meetingCode={meeting.code}
            messages={chatMessages}
            participants={displayParticipants}
            localParticipantId={localParticipant.id}
            localParticipantName={localParticipant.name}
            initialRecipientId={chatTargetForOpen}
            isConnected={isConnected}
            canChat={isLocalHost || meetingSettings.participantsCanChat}
            isHost={isLocalHost}
            chatPermission={chatPermission}
            onChangeChatPermission={(permission) => void handleChatPermissionChange(permission)}
            loadError={chatLoadError}
            onSendMessage={(body, recipientId) => {
              setChatLoadError(null);
              if (!sendChatMessage(body, recipientId)) {
                setChatLoadError("Reconnecting to the meeting. Try sending again shortly.");
              }
            }}
            onRetryHistory={() => {
              if (!isConnected) return;
              void getMeetingChatHistory(meeting.code, localParticipant.id, 50, 0, participantToken).then((response) => {
                mergeChatMessages(response.messages);
                setChatHistoryOffset(response.offset + response.messages.length);
                setHasMoreChatHistory(response.has_more);
                setChatLoadError(null);
              }).catch((error: unknown) => {
                setChatLoadError(error instanceof Error ? error.message : "Unable to load meeting chat.");
              });
            }}
            onPopOut={handlePopOutChat}
            onLoadOlder={() => {
              if (isLoadingOlderChat || !hasMoreChatHistory) return;
              setIsLoadingOlderChat(true);
              void getMeetingChatHistory(meeting.code, localParticipant.id, 50, chatHistoryOffset, participantToken)
                .then((response) => {
                  mergeChatMessages(response.messages);
                  setChatHistoryOffset(response.offset + response.messages.length);
                  setHasMoreChatHistory(response.has_more);
                })
                .catch((error: unknown) => {
                  setChatLoadError(error instanceof Error ? error.message : "Unable to load earlier messages.");
                })
                .finally(() => setIsLoadingOlderChat(false));
            }}
            hasMore={hasMoreChatHistory}
            isLoadingOlder={isLoadingOlderChat}
            onClose={() => { setIsChatOpen(false); setChatTargetForOpen(null); }}
          />
        )}
      </div>

      <ControlBar
        meetingCode={meeting.code}
        isMuted={media.isMuted}
        isCameraOff={media.isCameraOff}
        isScreenSharing={media.isScreenSharing}
        isParticipantsOpen={isParticipantsOpen}
        isChatOpen={isChatOpen}
        chatUnreadCount={chatUnreadCount}
        audioInputDevices={media.audioInputDevices}
        videoInputDevices={media.videoInputDevices}
        selectedAudioDeviceId={media.selectedAudioDeviceId}
        selectedVideoDeviceId={media.selectedVideoDeviceId}
        isWaitingRoomEnabled={meetingSettings.waitingRoom}
        isMeetingLocked={meetingSettings.locked}
        participantPermissions={{
          unmute_self: meetingSettings.participantsCanUnmute,
          start_video: meetingSettings.participantsCanStartVideo,
          chat: meetingSettings.participantsCanChat,
          rename_self: meetingSettings.participantsCanRenameSelf,
        }}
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
        onToggleChat={() => {
          if (isChatOpen) {
            setIsChatOpen(false);
            setChatTargetForOpen(null);
          } else {
            setChatTargetForOpen(null);
            setIsChatOpen(true);
          }
        }}
        onSendReaction={(emoji) => {
          sendReaction(emoji);
        }}
        onSelectAudioInput={(deviceId) => { void media.selectAudioInput(deviceId); }}
        onSelectVideoInput={(deviceId) => { void media.selectVideoInput(deviceId); }}
        onFlipCamera={() => { void media.flipCamera(); }}
        onOpenDeviceMenu={() => { void media.refreshInputDevices(); }}
        onChangeMeetingSetting={(action, enabled, permissionKey) => { void handleMeetingSettingChange(action, enabled, permissionKey); }}
        onTurnAllParticipantPermissionsOff={() => { void handleTurnAllParticipantPermissionsOff(); }}
        onToggleScreenShare={handleToggleScreenShare}
        onMuteAll={handleHostMuteAll}
        onLeaveMeeting={handleLeave}
        onEndMeetingForAll={handleEndForAll}
        onPopoverOpenChange={setBarPopoverOpen}
      />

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
