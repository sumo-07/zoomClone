"use client";

import React, { useEffect, useState } from "react";
import { ChatIcon } from "@/components/Icons";
import { getMeetingChatHistory, listChatConversations } from "@/lib/api";
import type { ChatConversation, MeetingChatMessage } from "@/types/meeting";
import { ChatMessageBody } from "@/components/meeting/ChatMessageBody";
import styles from "./MeetingChatHistory.module.css";

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

export function MeetingChatHistory() {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [selected, setSelected] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<MeetingChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listChatConversations().then((rows) => {
      if (active) setConversations(rows);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Unable to load meeting chats.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const openConversation = async (conversation: ChatConversation) => {
    setSelected(conversation);
    setMessages([]);
    setError(null);
    try {
      const history = await getMeetingChatHistory(conversation.meeting_code, undefined, 100);
      setMessages(history.messages);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load this conversation.");
    }
  };

  return (
    <section className={styles.view} aria-label="Meeting chat history">
      <header className={styles.heading}>
        <div><h1>Meeting Chat</h1><p>Messages from your meetings</p></div>
      </header>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.layout}>
        <div className={styles.conversationList} aria-label="Meeting conversations">
          {loading ? <p className={styles.empty}>Loading conversations…</p> : conversations.length === 0 ? (
            <div className={styles.emptyState}><span><ChatIcon size={24} /></span><strong>No meeting chats yet</strong><p>Messages from meetings you host or join will appear here.</p></div>
          ) : conversations.map((conversation) => (
            <button type="button" key={conversation.meeting_code} className={`${styles.conversation} ${selected?.meeting_code === conversation.meeting_code ? styles.selected : ""}`} onClick={() => void openConversation(conversation)}>
              <span className={styles.conversationIcon}><ChatIcon size={18} /></span>
              <span className={styles.conversationText}><strong>{conversation.meeting_title}</strong><small>{conversation.last_message.sender_name}: {conversation.last_message.body || "Attachment"}</small></span>
              <time>{formatTime(conversation.last_message.created_at)}</time>
            </button>
          ))}
        </div>
        <div className={styles.historyPanel}>
          {selected ? <>
            <header className={styles.historyHeader}><strong>{selected.meeting_title}</strong><span>{selected.meeting_status === "ended" ? "Ended meeting · Read only" : "Meeting chat history · Read only"}</span></header>
            <div className={styles.messages} aria-live="polite">
              {messages.map((message) => <article className={styles.message} key={message.id}>
                <div className={styles.messageMeta}><strong>{message.sender_name}</strong><time>{formatTime(message.created_at)}</time></div>
                <p><ChatMessageBody body={message.body} /></p>
              </article>)}
            </div>
          </> : <div className={styles.selectPrompt}>Select a meeting to view its chat history.</div>}
        </div>
      </div>
    </section>
  );
}
