"use client";

import React, { useEffect, useState } from "react";
import { Navbar } from "@/components/dashboard/Navbar";
import { SideRail, type RailSection } from "@/components/dashboard/SideRail";
import { getCurrentAccount, listMeetings } from "@/lib/api";
import type { Meeting } from "@/types/meeting";
import styles from "@/context/MeetingSessionShell.module.css";

interface WorkplaceMeetingShellProps {
  profileName?: string;
  onNavigateTab: (tab: RailSection) => void;
  children?: React.ReactNode;
}

export function WorkplaceMeetingShell({
  profileName: profileNameProp,
  onNavigateTab,
  children,
}: WorkplaceMeetingShellProps) {
  const [accountName, setAccountName] = useState("Alex Morgan");
  const [searchQuery, setSearchQuery] = useState("");
  const [meetings, setMeetings] = useState<Meeting[]>([]);

  useEffect(() => {
    let active = true;
    if (!profileNameProp) {
      void getCurrentAccount()
        .then((account) => {
          if (active && account.name) setAccountName(account.name);
        })
        .catch(() => undefined);
    }
    void listMeetings()
      .then((data) => {
        if (active) setMeetings(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [profileNameProp]);

  const resolvedProfileName = profileNameProp ?? accountName;

  return (
    <>
      <div className={styles.embeddedBackdrop}>
        <Navbar
          profileName={resolvedProfileName}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          meetings={meetings}
          onJoinOrStart={() => onNavigateTab("home")}
          onLogoClick={() => onNavigateTab("home")}
          onNavigateBack={() => onNavigateTab("home")}
          onNavigateForward={() => onNavigateTab("calendar")}
          onHistoryClick={() => onNavigateTab("home")}
          onOpenSettings={() => onNavigateTab("home")}
        />
        <SideRail
          activeSection={null}
          onSelectSection={onNavigateTab}
          onOpenSettings={() => onNavigateTab("home")}
        />
      </div>
      {children && <div className={styles.meetingContainerEmbedded}>{children}</div>}
    </>
  );
}
