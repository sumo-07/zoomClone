"use client";

import { useEffect, useRef, useState } from "react";
import { MeetingChatPanel } from "./MeetingChatPanel";
import type { MeetingChatMessage, Participant } from "@/types/meeting";
import styles from "./MeetingChatPopout.module.css";

interface PopoutState {
  meetingTitle: string;
  meetingCode: string;
  messages: MeetingChatMessage[];
  participants: Participant[];
  localParticipantId: string;
  localParticipantName: string;
  isConnected: boolean;
  canChat: boolean;
  isHost: boolean;
  chatPermission: "no_one" | "host_only" | "everyone_publicly" | "everyone_publicly_and_privately";
  loadError: string | null;
}

export function MeetingChatPopout() {
  const [snapshot, setSnapshot] = useState<PopoutState | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const channelId = new URLSearchParams(window.location.search).get("channel");
    if (!channelId || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(channelId);
    channelRef.current = channel;
    channel.onmessage = (event: MessageEvent<{ type?: string; payload?: PopoutState }>) => {
      if (event.data?.type === "state" && event.data.payload) setSnapshot(event.data.payload);
    };
    channel.postMessage({ type: "ready" });
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, []);

  if (!snapshot) {
    return <main className={styles.waiting}>Connecting to meeting chat…</main>;
  }

  const send = (body: string, recipientId: string | null) => {
    channelRef.current?.postMessage({ type: "send", body, recipientId });
  };

  return (
    <main className={styles.popoutPage}>
      <MeetingChatPanel
        meetingTitle={snapshot.meetingTitle}
        meetingCode={snapshot.meetingCode}
        messages={snapshot.messages}
        participants={snapshot.participants}
        localParticipantId={snapshot.localParticipantId}
        localParticipantName={snapshot.localParticipantName}
        isConnected={snapshot.isConnected}
        canChat={snapshot.canChat}
        isHost={snapshot.isHost}
        chatPermission={snapshot.chatPermission}
        onChangeChatPermission={(permission) => channelRef.current?.postMessage({ type: "chat-settings", permission })}
        loadError={snapshot.loadError}
        onSendMessage={send}
        onRetryHistory={() => channelRef.current?.postMessage({ type: "retry-history" })}
        onClose={() => {
          channelRef.current?.postMessage({ type: "popout-close" });
          window.close();
        }}
        isPopOut
      />
    </main>
  );
}
