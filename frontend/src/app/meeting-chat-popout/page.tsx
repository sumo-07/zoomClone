"use client";

import { useEffect, useState } from "react";
import { WelcomeScreen } from "@/components/dashboard/WelcomeScreen";
import { MeetingChatPopout } from "@/components/meeting/MeetingChatPopout";
import styles from "@/components/meeting/MeetingChatPopout.module.css";
import { continueAsDefault, getCurrentAccount, signIn, signUp } from "@/lib/api";

export default function MeetingChatPopoutPage() {
  const [entryLoading, setEntryLoading] = useState(true);
  const [showEntry, setShowEntry] = useState(true);

  useEffect(() => {
    let active = true;
    void getCurrentAccount()
      .then(() => {
        if (active) setShowEntry(false);
      })
      .catch(() => {
        if (active) setShowEntry(true);
      })
      .finally(() => {
        if (active) setEntryLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDefault = async () => {
    await continueAsDefault();
    setShowEntry(false);
  };

  const handleSignIn = async (email: string, password: string) => {
    await signIn(email, password);
    setShowEntry(false);
  };

  const handleSignUp = async (name: string, email: string, password: string, confirm: string) => {
    await signUp(name, email, password, confirm);
    setShowEntry(false);
  };

  if (entryLoading) {
    return <main className={styles.waiting} aria-busy="true">Checking session…</main>;
  }
  if (showEntry) {
    return <WelcomeScreen onDefault={handleDefault} onSignIn={handleSignIn} onSignUp={handleSignUp} />;
  }
  return <MeetingChatPopout />;
}
