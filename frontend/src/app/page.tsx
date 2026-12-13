"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ActionTiles } from "@/components/dashboard/ActionTiles";
import { CalendarView } from "@/components/dashboard/CalendarView";
import { ClockWidget } from "@/components/dashboard/ClockWidget";
import {
  JoinMeetingModal,
  ScheduleConfirmationModal,
  ScheduleMeetingModal,
  SettingsModal,
} from "@/components/dashboard/DashboardModals";
import {
  MeetingList,
  type MeetingListTab,
} from "@/components/dashboard/MeetingList";
import { MeetingDetailsModal } from "@/components/dashboard/MeetingDetailsModal";
import { MeetingChatHistory } from "@/components/dashboard/MeetingChatHistory";
import { WelcomeScreen } from "@/components/dashboard/WelcomeScreen";
import { Navbar } from "@/components/dashboard/Navbar";
import { type RailSection, SideRail } from "@/components/dashboard/SideRail";
import {
  ContactsIcon,
  MoreAppsIcon,
  NotesIcon,
  RecordingsIcon,
  SparklesIcon,
} from "@/components/Icons";
import { continueAsDefault, createMeeting, deleteMeeting as deleteMeetingApi, getCurrentAccount, getMeeting, getMeetingPasscode, getProfile, listMeetings, signIn, signOut, signUp, updateProfile, type AuthAccount } from "@/lib/api";
import { useMeetingSession } from "@/context/MeetingSessionContext";
import { getStoredMeetingPasscode, storeMeetingPasscode } from "@/lib/meeting";
import type { Meeting } from "@/types/meeting";
import styles from "./page.module.css";

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeSession, restoreMeeting } = useMeetingSession();
  const tabParam = searchParams.get("tab");
  const [activeSection, setActiveSection] = useState<RailSection>("home");
  const [meetingTab, setMeetingTab] = useState<MeetingListTab>("upcoming");
  const [activeQuickPill, setActiveQuickPill] = useState<
    "recordings" | "summaries" | "notes" | null
  >(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [profileName, setProfileName] = useState("Alex Morgan");
  const [entryLoading, setEntryLoading] = useState(true);
  const [showEntry, setShowEntry] = useState(true);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduledConfirmation, setScheduledConfirmation] = useState<Meeting | null>(null);
  const [scheduleInitialDate, setScheduleInitialDate] = useState<Date | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  useEffect(() => {
    if (
      tabParam === "home" ||
      tabParam === "chat" ||
      tabParam === "calendar" ||
      tabParam === "contacts" ||
      tabParam === "more"
    ) {
      setActiveSection(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    const sectionTitles: Record<RailSection, string> = {
      home: "Home",
      chat: "Chat",
      calendar: "Calendar",
      contacts: "Contacts",
      more: "More",
    };
    document.title = showEntry
      ? "Welcome"
      : showSettingsModal
        ? "Settings"
        : sectionTitles[activeSection];
  }, [activeSection, showEntry, showSettingsModal]);

  const fetchMeetings = useCallback(async () => {
    try {
      setError(null);
      const data = await listMeetings();
      setMeetings(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load meetings from server."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const removeMeeting = async (meeting: Meeting) => {
    const hostToken = typeof window === "undefined"
      ? null
      : sessionStorage.getItem(`zoom_host_token_${meeting.code}`);
    await deleteMeetingApi(meeting.code, hostToken);
    setMeetings((current) => current.filter((item) => item.code !== meeting.code));
    setSelectedMeeting(null);
    void fetchMeetings();
  };

  const editMeeting = async (meeting: Meeting) => {
    try {
      const canonicalMeeting = await getMeeting(meeting.code);
      const passcode = canonicalMeeting.requires_passcode
        ? getStoredMeetingPasscode(meeting.code) ?? await getMeetingPasscode(meeting.code)
        : null;
      setSelectedMeeting(null);
      setEditingMeeting({ ...canonicalMeeting, passcode });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load meeting settings.");
    }
  };

  useEffect(() => {
    let active = true;
    void getCurrentAccount().then((account) => {
      if (!active) return;
      setProfileName(account.name);
      setShowEntry(false);
      void fetchMeetings();
      void getProfile().then((profile) => setProfileName(profile.name));
    }).catch(() => {
      if (active) setShowEntry(true);
    }).finally(() => { if (active) setEntryLoading(false); });
    return () => { active = false; };
  }, [fetchMeetings]);

  const enterAccount = (account: AuthAccount) => {
    for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith("zoom_host_token_") || key?.startsWith("zoom_host_intent_") || key?.startsWith("zoom_meeting_passcode_")) {
        sessionStorage.removeItem(key);
      }
    }
    setProfileName(account.name);
    setMeetings([]);
    setSelectedMeeting(null);
    setEditingMeeting(null);
    setSearchQuery("");
    setActiveSection("home");
    setShowEntry(false);
    setIsLoading(true);
    void fetchMeetings();
    void getProfile().then((profile) => setProfileName(profile.name));
  };
  const handleDefault = async () => {
    const account = await continueAsDefault();
    enterAccount(account);
  };
  const handleSignIn = async (email: string, password: string) => enterAccount(await signIn(email, password));
  const handleSignUp = async (name: string, email: string, password: string, confirm: string) => enterAccount(await signUp(name, email, password, confirm));
  const handleSignOut = async () => {
    await signOut();
    for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith("zoom_host_token_") || key?.startsWith("zoom_host_intent_") || key?.startsWith("zoom_meeting_passcode_")) {
        sessionStorage.removeItem(key);
      }
    }
    setMeetings([]);
    setSelectedMeeting(null);
    setEditingMeeting(null);
    setShowSettingsModal(false);
    setShowEntry(true);
  };

  const saveProfileName = async (name: string) => {
    const profile = await updateProfile(name);
    setProfileName(profile.name);
    setMeetings((current) => current.map((meeting) => ({ ...meeting, host_name: profile.name })));
    setSelectedMeeting((current) => current ? { ...current, host_name: profile.name } : current);
  };

  const navigateToMeeting = (code: string, name?: string, occurrenceAt?: string | null) => {
    if (!code || code === "undefined") {
      setError("Invalid meeting code.");
      return;
    }
    const params = new URLSearchParams();
    if (name) params.set("name", name);
    if (occurrenceAt) params.set("occurrence", occurrenceAt);
    const query = params.toString() ? `?${params.toString()}` : "";
    router.push(`/meeting/${encodeURIComponent(code)}${query}`);
  };

  const startMeetingAsHost = (code: string, occurrenceAt?: string | null) => {
    const targetMeeting = meetings.find((item) => item.code === code);
    if (typeof window !== "undefined" && code && targetMeeting?.status !== "active") {
      sessionStorage.setItem(`zoom_host_intent_${code}`, "1");
    }
    navigateToMeeting(code, profileName, occurrenceAt);
  };

  const handleNewMeeting = async (usePmi?: boolean) => {
    if (isCreating) return;
    setIsCreating(true);
    setError(null);
    try {
      const meeting = await createMeeting({
        title: usePmi
          ? `${profileName}'s Personal Meeting Room`
          : `${profileName}'s Zoom Meeting`,
        host_name: profileName,
        is_instant: true,
      });
      if (!meeting.code) {
        throw new Error("Server did not return a meeting code.");
      }
      if (typeof window !== "undefined" && meeting.host_token) {
        sessionStorage.setItem(`zoom_host_token_${meeting.code}`, meeting.host_token);
      }
      navigateToMeeting(meeting.code, profileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start meeting.");
      setIsCreating(false);
    }
  };

  const filteredMeetings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return meetings;
    return meetings.filter((m) => {
      const titleMatch = m.title.toLowerCase().includes(q);
      const hostMatch = (m.host_name ?? "Alex Morgan").toLowerCase().includes(q);
      const codeMatch = m.code.replace(/\s+/g, "").toLowerCase().includes(q.replace(/\s+/g, ""));
      return titleMatch || hostMatch || codeMatch;
    });
  }, [meetings, searchQuery]);

  const upcomingMeetings = useMemo(
    () =>
      filteredMeetings.filter(
        (m) => m.status === "scheduled" || m.status === "active"
      ),
    [filteredMeetings]
  );

  const recentMeetings = useMemo(
    () => filteredMeetings.filter((m) => m.status === "ended"),
    [filteredMeetings]
  );

  if (entryLoading) return <div className={styles.page} aria-busy="true" />;
  if (showEntry) return <WelcomeScreen onDefault={handleDefault} onSignIn={handleSignIn} onSignUp={handleSignUp} />;

  return (
    <div className={styles.page}>
      <Navbar
        profileName={profileName}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        meetings={meetings}
        onJoinOrStart={startMeetingAsHost}
        onLogoClick={() => {
          setActiveSection("home");
          if (tabParam) {
            router.replace("/");
          }
        }}
        onNavigateBack={() => setActiveSection("home")}
        onNavigateForward={() => setActiveSection("calendar")}
        onHistoryClick={() => {
          setActiveSection("home");
          setMeetingTab("recent");
        }}
        onOpenSettings={() => setShowSettingsModal(true)}
      />

      <div className={styles.shell}>
        <SideRail
          activeSection={activeSection}
          onSelectSection={(section) => {
            setActiveSection(section);
            if (tabParam) {
              router.replace(section === "home" ? "/" : `/?tab=${encodeURIComponent(section)}`);
            }
          }}
          onOpenSettings={() => setShowSettingsModal(true)}
        />

        <main className={styles.canvasArea}>
          <div
            className={`${styles.canvas} ${activeSection === "calendar" ? styles.canvasCalendar : ""}`}
            data-section={activeSection}
          >
            {error && (
              <div className={styles.errorBanner} role="alert">
                <span>{error}</span>
                <button
                  type="button"
                  className="btn btnSecondary"
                  onClick={fetchMeetings}
                >
                  Retry
                </button>
              </div>
            )}

            <div key={activeSection} className={styles.sectionContent}>
            {activeSection === "home" && (
              <div className={styles.homeStack}>
                <ClockWidget />

                <ActionTiles
                  onNewMeeting={handleNewMeeting}
                  onJoinMeeting={() => setShowJoinModal(true)}
                  onScheduleMeeting={() => {
                    setActiveSection("calendar");
                    setScheduleInitialDate(null);
                    setShowScheduleModal(true);
                  }}
                  onShareScreen={() =>
                    setError(
                      "Zoom Notes is a placeholder here. Use New meeting, Join, Schedule, Calendar, or Meeting Chat."
                    )
                  }
                  isCreating={isCreating}
                  hasActiveMeeting={Boolean(activeSession)}
                  onBackToMeeting={restoreMeeting}
                />

                <div className={styles.quickPills} aria-label="Quick access">
                  <button
                    type="button"
                    className={`${styles.quickPill} ${activeQuickPill === "recordings" ? styles.quickPillActive : ""}`}
                    onClick={() => {
                      setActiveQuickPill("recordings");
                      setError(
                        "Cloud Recordings is a placeholder here. Use New meeting, Join, Schedule, Calendar, or Meeting Chat."
                      );
                    }}
                  >
                    <span className={`${styles.pillCircle} ${styles.pillRose}`}>
                      <RecordingsIcon size={15} />
                    </span>
                    <span className={styles.pillLabel}>Recordings</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.quickPill} ${activeQuickPill === "summaries" ? styles.quickPillActive : ""}`}
                    onClick={() => {
                      setActiveQuickPill("summaries");
                      setError(
                        "AI Summaries is a placeholder here. Use New meeting, Join, Schedule, Calendar, or Meeting Chat."
                      );
                    }}
                  >
                    <span className={`${styles.pillCircle} ${styles.pillIndigo}`}>
                      <SparklesIcon size={15} />
                    </span>
                    <span className={styles.pillLabel}>Summaries</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.quickPill} ${activeQuickPill === "notes" ? styles.quickPillActive : ""}`}
                    onClick={() => {
                      setActiveQuickPill("notes");
                      setError(
                        "My Notes is a placeholder here. Use New meeting, Join, Schedule, Calendar, or Meeting Chat."
                      );
                    }}
                  >
                    <span className={`${styles.pillCircle} ${styles.pillSky}`}>
                      <NotesIcon size={15} />
                    </span>
                    <span className={styles.pillLabel}>My Notes</span>
                  </button>
                </div>

                <MeetingList
                  activeTab={meetingTab}
                  onTabChange={setMeetingTab}
                  upcomingMeetings={upcomingMeetings}
                  recentMeetings={recentMeetings}
                  isLoading={isLoading}
                  searchQuery={searchQuery}
                  onJoinOrStart={startMeetingAsHost}
                  onSelectMeeting={setSelectedMeeting}
                  onScheduleClick={() => {
                    setScheduleInitialDate(null);
                    setShowScheduleModal(true);
                  }}
                  onRefresh={fetchMeetings}
                />
              </div>
            )}

            {activeSection === "chat" && (
              <MeetingChatHistory />
            )}

            {activeSection === "calendar" && (
              <CalendarView
                meetings={filteredMeetings}
                profileName={profileName}
                isLoading={isLoading}
                onRefresh={fetchMeetings}
                onSelectMeeting={setSelectedMeeting}
                onScheduleClick={(initialDate) => {
                  setScheduleInitialDate(initialDate ?? null);
                  setShowScheduleModal(true);
                }}
              />
            )}

            {activeSection === "contacts" && (
              <div className={styles.placeholderCard}>
                <span className={styles.placeholderIcon}>
                  <ContactsIcon size={28} />
                </span>
                <h1 className={styles.placeholderTitle}>Contacts</h1>
                <p className={styles.placeholderText}>
                  Your team directory and external contacts will appear here.
                </p>
              </div>
            )}

            {activeSection === "more" && (
              <div className={styles.placeholderCard}>
                <span className={styles.placeholderIcon}>
                  <MoreAppsIcon size={28} />
                </span>
                <h1 className={styles.placeholderTitle}>More Apps</h1>
                <p className={styles.placeholderText}>
                  Explore Zoom Workplace apps, whiteboard, and integrations.
                </p>
              </div>
            )}
            </div>
          </div>
        </main>
      </div>

      {showJoinModal && (
        <JoinMeetingModal
          defaultName={profileName}
          onClose={() => setShowJoinModal(false)}
          onJoin={(code, name) => {
            setShowJoinModal(false);
            navigateToMeeting(code, name);
          }}
        />
      )}

      {showScheduleModal && (
        <ScheduleMeetingModal
          initialDate={scheduleInitialDate}
          onClose={() => {
            setShowScheduleModal(false);
            setScheduleInitialDate(null);
          }}
          onScheduled={(meeting) => {
            setShowScheduleModal(false);
            setScheduleInitialDate(null);
            if (typeof window !== "undefined" && meeting.host_token) {
              sessionStorage.setItem(`zoom_host_token_${meeting.code}`, meeting.host_token);
            }
            storeMeetingPasscode(meeting.code, meeting.passcode);
            setMeetings((prev) => [meeting, ...prev]);
            void fetchMeetings();
            setScheduledConfirmation(meeting);
          }}
        />
      )}

      {editingMeeting && (
        <ScheduleMeetingModal
          initialMeeting={editingMeeting}
          onClose={() => setEditingMeeting(null)}
          onUpdated={(meeting) => {
            storeMeetingPasscode(meeting.code, meeting.passcode);
            setEditingMeeting(null);
            setSelectedMeeting(meeting);
            setMeetings((prev) => {
              const rest = prev.filter((item) => item.code !== meeting.code);
              return [meeting, ...rest];
            });
            void fetchMeetings();
          }}
        />
      )}

      {scheduledConfirmation && (
        <ScheduleConfirmationModal
          meeting={scheduledConfirmation}
          onClose={() => setScheduledConfirmation(null)}
        />
      )}

      {selectedMeeting && (
        <MeetingDetailsModal
          meeting={selectedMeeting}
          onClose={() => setSelectedMeeting(null)}
          onStart={(code, occurrenceAt) => {
            setSelectedMeeting(null);
            startMeetingAsHost(code, occurrenceAt);
          }}
          onEdit={editMeeting}
          onDelete={removeMeeting}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          profileName={profileName}
          onSaveProfileName={saveProfileName}
          onSignOut={handleSignOut}
          onClose={() => setShowSettingsModal(false)}
        />
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className={styles.page} aria-busy="true" />}>
      <DashboardContent />
    </Suspense>
  );
}
