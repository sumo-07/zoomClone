"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChatMessageBody } from "./ChatMessageBody";
import { ChatIcon, CloseIcon, MoreDotsIcon, PaperclipIcon, PopOutIcon } from "@/components/Icons";
import type { MeetingChatMessage, Participant } from "@/types/meeting";
import styles from "./MeetingChatPanel.module.css";

const EMOJI = ["😀", "😂", "😍", "👍", "👏", "🎉", "❤️", "😮", "🙏", "🔥", "✅", "👀"];

interface MeetingChatPanelProps {
  meetingTitle: string;
  meetingCode: string;
  messages: MeetingChatMessage[];
  participants: Participant[];
  localParticipantId: string;
  localParticipantName: string;
  initialRecipientId?: string | null;
  isConnected: boolean;
  canChat?: boolean;
  isHost?: boolean;
  chatPermission?: "no_one" | "host_only" | "everyone_publicly" | "everyone_publicly_and_privately";
  onChangeChatPermission?: (permission: "no_one" | "host_only" | "everyone_publicly" | "everyone_publicly_and_privately") => void;
  loadError: string | null;
  onSendMessage: (body: string, recipientId: string | null) => void;
  onRetryHistory: () => void;
  onClose: () => void;
  onPopOut?: () => void;
  isPopOut?: boolean;
  onLoadOlder?: () => void;
  hasMore?: boolean;
  isLoadingOlder?: boolean;
}

function messageTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function MeetingChatPanel({
  meetingTitle,
  meetingCode,
  messages,
  participants,
  localParticipantId,
  localParticipantName,
  initialRecipientId,
  isConnected,
  canChat = true,
  isHost = false,
  chatPermission = "everyone_publicly_and_privately",
  onChangeChatPermission,
  loadError,
  onSendMessage,
  onRetryHistory,
  onClose,
  onPopOut,
  isPopOut = false,
  onLoadOlder,
  hasMore = false,
  isLoadingOlder = false,
}: MeetingChatPanelProps) {
  const [selectedRecipientId, setSelectedRecipientId] = useState<string | null>(initialRecipientId ?? null);
  const [recipientMenuOpen, setRecipientMenuOpen] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [newMessagesBelow, setNewMessagesBelow] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const wasNearBottom = useRef(true);

  const activeParticipants = useMemo(
    () => participants.filter((participant) => participant.id && participant.id !== localParticipantId && !participant.is_waiting)
      .filter((participant) => isHost || chatPermission === "everyone_publicly_and_privately" || (chatPermission === "host_only" && participant.is_host)),
    [participants, localParticipantId, isHost, chatPermission],
  );
  const selectedRecipient = activeParticipants.find((participant) => participant.id === selectedRecipientId);
  const chatIsAllowed = canChat && (isHost || chatPermission !== "no_one");

  useEffect(() => {
    if (initialRecipientId) setSelectedRecipientId(initialRecipientId);
  }, [initialRecipientId]);

  useEffect(() => {
    if (chatPermission === "host_only" && !isHost) {
      const host = activeParticipants.find((participant) => participant.is_host);
      if (host) setSelectedRecipientId(host.id);
    } else if (chatPermission === "everyone_publicly" && selectedRecipientId) {
      setSelectedRecipientId(null);
    }
  }, [activeParticipants, chatPermission, isHost, selectedRecipientId]);

  useEffect(() => {
    if (selectedRecipientId && !activeParticipants.some((participant) => participant.id === selectedRecipientId)) {
      setSelectedRecipientId(null);
      setRecipientMenuOpen(false);
      setNotice("That participant left the meeting. Your message will go to Meeting Group Chat.");
    }
  }, [activeParticipants, selectedRecipientId]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (wasNearBottom.current) {
      list.scrollTop = list.scrollHeight;
      setNewMessagesBelow(false);
    } else {
      setNewMessagesBelow(true);
    }
  }, [messages]);

  const handleScroll = () => {
    const list = listRef.current;
    if (!list) return;
    wasNearBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 64;
    if (wasNearBottom.current) setNewMessagesBelow(false);
  };

  const insertAtSelection = (value: string) => {
    const textarea = textareaRef.current;
    if (!textarea) {
      setDraft((current) => `${current}${value}`);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextDraft = `${draft.slice(0, start)}${value}${draft.slice(end)}`;
    setDraft(nextDraft);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + value.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const wrapSelection = (before: string, after = before) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = draft.slice(start, end);
    const replacement = `${before}${selected || "text"}${after}`;
    const nextDraft = `${draft.slice(0, start)}${replacement}${draft.slice(end)}`;
    setDraft(nextDraft);
    requestAnimationFrame(() => {
      textarea.focus();
      const selectionStart = start + before.length;
      textarea.setSelectionRange(selectionStart, selectionStart + (selected || "text").length);
    });
  };

  const submit = () => {
    const body = draft.trim();
    if (!body || !isConnected || !chatIsAllowed) return;
    onSendMessage(body, selectedRecipientId);
    setDraft("");
    setEmojiOpen(false);
    setMoreOpen(false);
    wasNearBottom.current = true;
    textareaRef.current?.focus();
  };

  const copyMeetingId = async () => {
    try {
      await navigator.clipboard.writeText(meetingCode);
      setNotice("Meeting ID copied.");
    } catch {
      setNotice("Unable to copy the Meeting ID in this browser.");
    }
    setMoreOpen(false);
  };

  return (
    <aside className={`${styles.panel} ${isPopOut ? styles.popOutPanel : ""}`} aria-label="Meeting chat">
      <header className={styles.header}>
        <span className={styles.headerIcon} aria-hidden="true"><ChatIcon size={18} /></span>
        <h2 className={styles.title}>{meetingTitle}</h2>
        {isHost && onChangeChatPermission && <div className={styles.chatSettingsWrap}>
          <button type="button" className={styles.headerButton} aria-label="Chat settings" title="Chat settings" aria-expanded={chatSettingsOpen} onClick={() => setChatSettingsOpen((open) => !open)}><MoreDotsIcon size={18} /></button>
          {chatSettingsOpen && <div className={styles.chatSettingsMenu} role="menu" aria-label="Chat settings">
            <strong>Who can chat?</strong>
            {([
              ["no_one", "No one"],
              ["host_only", "Host only"],
              ["everyone_publicly", "Everyone publicly"],
              ["everyone_publicly_and_privately", "Everyone publicly and privately"],
            ] as const).map(([permission, label]) => <button type="button" role="menuitemradio" aria-checked={chatPermission === permission} key={permission} onClick={() => { onChangeChatPermission(permission); setChatSettingsOpen(false); }}>{chatPermission === permission ? "✓ " : "　"}{label}</button>)}
          </div>}
        </div>}
        {onPopOut && !isPopOut && (
          <button type="button" className={styles.headerButton} onClick={onPopOut} aria-label="Pop out meeting chat" title="Pop out">
            <PopOutIcon size={17} />
          </button>
        )}
        <button type="button" className={styles.headerButton} onClick={onClose} aria-label="Close meeting chat" title="Close">
          <CloseIcon size={18} />
        </button>
      </header>

      <p className={styles.groupNotice}>
        Messages addressed to &quot;Meeting Group Chat&quot; will also appear in the meeting group chat in Team Chat
      </p>

      <div className={styles.messageList} ref={listRef} onScroll={handleScroll} aria-live="polite" aria-relevant="additions text">
        <div className={styles.messageHistory}>
        {hasMore && onLoadOlder && (
          <button type="button" className={styles.loadOlder} onClick={onLoadOlder} disabled={isLoadingOlder}>
            {isLoadingOlder ? "Loading…" : "Load earlier messages"}
          </button>
        )}
        {loadError && (
          <div className={styles.errorNotice} role="alert">
            <span>{loadError}</span>
            <button type="button" onClick={onRetryHistory}>Retry</button>
          </div>
        )}
        {!messages.length && !loadError && (
          <div className={styles.emptyState}>No messages yet. Start the conversation.</div>
        )}
        {messages.map((message) => {
          const own = message.sender_participant_id === localParticipantId;
          const direct = message.recipient_participant_id !== null;
          return (
            <article className={`${styles.message} ${own ? styles.ownMessage : ""}`} key={message.id}>
              <div className={styles.messageMeta}>
                <span className={styles.sender}>{own ? localParticipantName : message.sender_name}</span>
                {direct && <span className={styles.directLabel}>{own ? "Direct Message" : "to You"}</span>}
                <time className={styles.time} dateTime={message.created_at}>{messageTime(message.created_at)}</time>
              </div>
              <div className={styles.bubble}><ChatMessageBody body={message.body} /></div>
            </article>
          );
        })}
        </div>
      </div>
      {newMessagesBelow && (
        <button type="button" className={styles.jumpButton} onClick={() => {
          if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
          wasNearBottom.current = true;
          setNewMessagesBelow(false);
        }}>New messages ↓</button>
      )}

      {notice && <div className={styles.transientNotice} role="status">{notice}<button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">×</button></div>}

      <footer className={styles.composerArea}>
        <div className={styles.recipientRow}>
          <span className={styles.toLabel}>To:</span>
          <div className={styles.recipientWrap}>
            <button
              type="button"
              className={styles.recipientButton}
              aria-expanded={recipientMenuOpen}
              aria-haspopup="listbox"
              onClick={() => setRecipientMenuOpen((open) => !open)}
            >
              {selectedRecipient?.name ?? "Meeting Group Chat"}<span aria-hidden="true">⌄</span>
            </button>
            {recipientMenuOpen && (
              <div className={styles.recipientMenu} role="listbox" aria-label="Message recipient">
                <button type="button" role="option" aria-selected={!selectedRecipientId} onClick={() => { setSelectedRecipientId(null); setRecipientMenuOpen(false); setNotice(null); }}>Meeting Group Chat</button>
                {activeParticipants.map((participant) => (
                  <button type="button" role="option" aria-selected={selectedRecipientId === participant.id} key={participant.id} onClick={() => { setSelectedRecipientId(participant.id); setRecipientMenuOpen(false); setNotice(null); }}>
                    {participant.name}{participant.is_host ? " (Host)" : ""}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <p className={styles.visibilityNotice}>
          {!chatIsAllowed
            ? "The host has disabled participant chat."
            : selectedRecipient
            ? `Only you and ${selectedRecipient.name} can see this message.`
            : `Messages sent to Meeting Group Chat can be seen by everyone in ${meetingTitle}.`}
        </p>

        <textarea
          ref={textareaRef}
          className={styles.composer}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={!chatIsAllowed ? "Chat is disabled by the host" : isConnected ? "Type message here…" : "Reconnecting to meeting…"}
          aria-label="Type a meeting chat message"
          maxLength={2000}
          disabled={!isConnected || !chatIsAllowed}
          rows={2}
        />

        <div className={styles.composerToolbar}>
          <div className={styles.toolbarGroup}>
            <div className={styles.toolWrap}>
              <button type="button" className={styles.toolButton} aria-label="Formatting options" title="Formatting" aria-expanded={formatOpen} onClick={() => setFormatOpen((open) => !open)}>T̲</button>
              {formatOpen && (
                <div className={styles.formatMenu} role="menu" aria-label="Formatting options">
                  <button type="button" role="menuitem" onClick={() => { wrapSelection("**"); setFormatOpen(false); }}>Bold</button>
                  <button type="button" role="menuitem" onClick={() => { wrapSelection("*"); setFormatOpen(false); }}>Italic</button>
                  <button type="button" role="menuitem" onClick={() => { wrapSelection("~~"); setFormatOpen(false); }}>Strikethrough</button>
                  <button type="button" role="menuitem" onClick={() => { wrapSelection("`"); setFormatOpen(false); }}>Inline code</button>
                </div>
              )}
            </div>
            <button type="button" className={styles.toolButton} aria-label="Attach files" title="Attach files" onClick={() => setNotice("File sharing is not enabled.")}>
              <PaperclipIcon size={17} />
            </button>
            <div className={styles.toolWrap}>
              <button type="button" className={styles.toolButton} aria-label="Insert emoji" title="Emoji" aria-expanded={emojiOpen} onClick={() => setEmojiOpen((open) => !open)}>☺</button>
              {emojiOpen && (
                <div className={styles.emojiPicker} role="grid" aria-label="Choose an emoji">
                  {EMOJI.map((emoji) => <button type="button" role="gridcell" key={emoji} aria-label={emoji} onClick={() => insertAtSelection(emoji)}>{emoji}</button>)}
                </div>
              )}
            </div>
            <div className={styles.toolWrap}>
              <button type="button" className={styles.toolButton} aria-label="More chat options" title="More chat options" aria-expanded={moreOpen} onClick={() => setMoreOpen((open) => !open)}>•••</button>
              {moreOpen && (
                <div className={styles.moreMenu} role="menu" aria-label="More chat options">
                  <button type="button" role="menuitem" onClick={() => { setDraft(""); setMoreOpen(false); }}>Clear draft</button>
                  <button type="button" role="menuitem" onClick={() => void copyMeetingId()}>Copy Meeting ID</button>
                </div>
              )}
            </div>
          </div>
          <button type="button" className={styles.sendButton} onClick={submit} disabled={!draft.trim() || !isConnected || !chatIsAllowed} aria-label="Send message" title="Send message">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20.5 22 12 3 3.5l1.7 7.1L15 12l-10.3 1.4L3 20.5Z" fill="currentColor" /></svg>
          </button>
        </div>
      </footer>
    </aside>
  );
}
