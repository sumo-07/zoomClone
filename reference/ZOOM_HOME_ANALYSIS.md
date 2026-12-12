# Zoom Workplace Web — Home Page Analysis

**Source**: Phase 1 live browser inspection and reference screenshots (`1885 × 838` viewport) in [`reference/screenshots/`](file:///mnt/e/Projects/zoom/reference/screenshots):
- [`home-initial.png`](file:///mnt/e/Projects/zoom/reference/screenshots/home-initial.png)
- [`home-new-meeting-dropdown.png`](file:///mnt/e/Projects/zoom/reference/screenshots/home-new-meeting-dropdown.png)
- [`home-discover-dropdown.png`](file:///mnt/e/Projects/zoom/reference/screenshots/home-discover-dropdown.png)
- [`home-date-popover.png`](file:///mnt/e/Projects/zoom/reference/screenshots/home-date-popover.png)

---

## 1. Complete Component Hierarchy

```text
ZoomWorkplaceAppShell
├── TopHeaderBar (64px height)
│   ├── HeaderLeftCluster
│   │   ├── BrandLockup ("zoom" wordmark | "Workplace")
│   │   ├── DiscoverProductsTrigger ("Discover products ▾")
│   │   │   └── DiscoverMegaMenuPopover (when open)
│   │   │       ├── CategorySidebar (5 categories)
│   │   │       ├── ProductGridPanel (header + 2-column product list)
│   │   │       ├── PromoFeatureCard ("My Notes, your AI note taker NEW")
│   │   │       └── MegaMenuFooter ("Install on desktop / Download center", "Get in touch / +1.888.799.9666")
│   │   └── PricingLink ("Pricing")
│   ├── HeaderCenterCluster
│   │   ├── HistoryNavButtons ("<", ">", Recent History clock)
│   │   └── GlobalSearchInput ("Search (Ctrl+K)")
│   └── HeaderRightCluster
│       ├── AdminCenterLink ("Admin Center")
│       ├── DownloadButton ("Download")
│       ├── UpgradeButton ("Upgrade")
│       ├── NotificationBellButton
│       └── UserProfileAvatar (with green online status dot)
└── AppBody (flex row, below 64px header)
    ├── LeftNavigationRail (80px width)
    │   ├── PrimaryNavTabs
    │   │   ├── NavTab ("Home" — active)
    │   │   ├── NavTab ("Chat")
    │   │   ├── NavTab ("Calendar")
    │   │   ├── NavTab ("Contacts")
    │   │   └── NavTab ("More" "...")
    │   └── BottomPinnedNav
    │       └── NavTab ("Settings")
    └── MainContentCanvas (rounded white container)
        └── HomeWorkspace (centered single-column stack)
            ├── ClockAndDateHero
            │   ├── CurrentTimeDisplay ("12:21 PM")
            │   └── CurrentDateSubtitle ("Saturday, December 12")
            ├── QuickActionSquirclesRow (4 actions)
            │   ├── NewMeetingAction ("New meeting ▾", #ff742e squircle)
            │   │   └── PMIPopoverMenu (when ▾ clicked)
            │   ├── JoinAction ("Join", #0e71eb squircle)
            │   ├── ScheduleAction ("Schedule", #0e71eb squircle)
            │   └── NewNoteAction ("New note", #0e71eb squircle)
            ├── SecondaryShortcutsRow (600px width, 3 equal cards)
            │   ├── ShortcutCard ("Recordings")
            │   ├── ShortcutCard ("Summaries")
            │   └── ShortcutCard ("My Notes")
            └── AgendaScheduleWidget (600px width)
                ├── AgendaHeaderBar ("Today, Dec 12 ▾")
                │   └── DatePickerPopover (when header clicked)
                ├── AgendaToolbar ("Today" pill, "<", ">", "...")
                └── AgendaEventList
                    └── CurrentMeetingCard ("Ujjawal Singh Bisht's Zoom Meeting", "Now", "Start")
```

---

## 2. Layout Measurements and Positioning

| Region / Element | Observed Measurement / Positioning |
| :--- | :--- |
| **Viewport (reference captures)** | `1885px × 838px` |
| **Top Header Bar** | `64px` fixed height, full-width horizontal flex bar |
| **Left Navigation Rail** | `80px` fixed width, vertical flex column (`justify-content: space-between` between primary tabs and bottom `Settings`) |
| **Rail Navigation Tabs** | `72px × 56px` rounded containers centered horizontally within the `80px` rail |
| **Main Content Canvas** | Fills remaining viewport width (`calc(100% - 80px)`) and height (`calc(100% - 64px)`), rounded top-left and bottom-left corners, inset on `#f1f4f6` shell |
| **Home Content Stack** | Horizontally centered column inside `MainContentCanvas` with generous top breathing room above the clock |
| **Quick Action Squircles** | `56px × 56px` icon containers with `20px` border-radius; 4 items spaced evenly in a centered row |
| **Secondary Shortcuts Row** | `600px` total width, 3 equal-width horizontal pill/card buttons (`Recordings`, `Summaries`, `My Notes`) with uniform gap |
| **Agenda / Schedule Widget** | `600px` total width, rounded card container below the shortcuts row |
| **Search Bar (`Search (Ctrl+K)`)** | Centered in header alongside `<`, `>`, and history clock; pill/rounded rectangular input |
| **PMI Popover (`New meeting ▾`)** | Anchored directly beneath the `New meeting ▾` trigger, overlapping the `Recordings` / `Summaries` row |
| **Date Picker Popover (`Today, Dec 12 ▾`)** | Anchored directly beneath the agenda header with a top-center pointer caret |
| **Discover Products Mega-Menu** | Anchored beneath the header's left-center region, spanning ~80% of the viewport width |

---

## 3. Color Palette

All exact hex values observed during Phase 1 inspection:

| Token / Role | Hex Value | Usage on Home Page |
| :--- | :--- | :--- |
| **Shell / Chrome Background** | `#f1f4f6` | Top header bar and left navigation rail background |
| **Surface / Card Background** | `#ffffff` | Main content canvas, active rail tab, shortcut cards, agenda widget, popovers |
| **Border / Hairline Divider** | `#dfe3e8` | Shortcut card borders, agenda widget outer border, `Today` pill border, internal dividers |
| **Subtle Neutral Fill** | `#ededf4` | Search bar background, subtle secondary fills |
| **Primary Brand / Focus Blue** | `#0d6bde` | Active `Home` rail tab border, active links, selected calendar date border/text, `Download` button text |
| **Primary Action Blue** | `#0e71eb` | `Zoom` wordmark, `Join` / `Schedule` / `New note` squircles, `Upgrade` button, `Start` button |
| **New Meeting Orange** | `#ff742e` | `New meeting` squircle background |
| **Primary Ink** | `#232333` | Clock (`12:21 PM`), `Workplace` title, widget headings, active menu labels |
| **Body / Card Title Ink** | `#222325` | Meeting card title (`Ujjawal Singh Bisht's Zoom Meeting`), primary body text |
| **Secondary Text** | `#555b62` | Header nav links (`Discover products`, `Pricing`, `Admin Center`), meeting time & host metadata |
| **Muted / Icon Text** | `#6e7680` | Date subtitle (`Saturday, December 12`), rail inactive labels, history chevrons, search placeholder |
| **Soft Blue Tint** | `#f2f8ff` | Active meeting card background, `Download` pill fill, active mega-menu category fill, today date highlight |
| **Soft Blue Border** | `#a8ccf8` | Active/current meeting card border inside the agenda widget, selected date ring |
| **Live Status Accent** | Crimson/Red (observed in `Now` label) | `Now` live status text inside the active meeting card |

---

## 4. Typography

- **Font Stack**: `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` (native OS system UI stack).
- **Hierarchy Observed**:
  - **Clock Hero (`12:21 PM`)**: Display size (~`44px–48px`), Bold (`700`), tight line-height, `#232333`.
  - **Date Subtitle (`Saturday, December 12`)**: Body/Subhead (~`14px–15px`), Regular (`400`), `#6e7680`.
  - **Workplace Brand Title (`Workplace`)**: ~`18px–20px`, Semibold (`600`), `#232333`.
  - **Header Navigation & Action Labels**: ~`13px–14px`, Medium (`500`), `#555b62` (links) / `#ffffff` (`Upgrade`) / `#0d6bde` (`Download`).
  - **Rail Tab Labels (`Home`, `Chat`, etc.)**: ~`11px–12px`, Medium (`500`), `#232333` (active) / `#6e7680` (inactive).
  - **Quick Action Labels (`New meeting`, `Join`, `Schedule`, `New note`)**: ~`13px`, Regular/Medium (`400–500`), `#555b62`.
  - **Shortcut Card Labels (`Recordings`, `Summaries`, `My Notes`)**: ~`14px`, Semibold (`600`), `#232333`.
  - **Agenda Header (`Today, Dec 12`)**: ~`14px–15px`, Semibold (`600`), `#232333`.
  - **Meeting Card Title**: ~`14px`, Semibold (`600`), `#222325`.
  - **Meeting Card Metadata (`12:00 - 12:30 PM`, `Host: ...`)**: ~`12px–13px`, Regular (`400`), `#555b62`.
  - **Live Badge (`Now`)**: ~`11px–12px`, Semibold (`600`).

---

## 5. Icons and Assets

- **Brand Assets**: `zoom` vector wordmark (`#0e71eb`), vertical separator, `Workplace` text.
- **Header Icons**: Down chevron (`▾`), left/right history chevrons (`<`, `>`), circular clock-arrow (recent history), magnifying glass (search), notification bell, user avatar photo with green presence indicator.
- **Navigation Rail Icons** (line-art style when inactive, heavier/filled emphasis when active): Home house, Chat speech bubble with lines, Calendar grid, Contacts user card, More horizontal ellipsis (`...`), Settings gear.
- **Quick Action Squircle Icons** (solid white vectors inside `56×56px` squircles):
  - `New meeting`: Video camera with slash/meet glyph on `#ff742e`.
  - `Join`: Rounded square containing `+` on `#0e71eb`.
  - `Schedule`: Calendar page displaying `19` on `#0e71eb`.
  - `New note`: Diagonal pencil with sparkle accents on `#0e71eb`.
- **Shortcut Card Icons** (soft pastel circular badges):
  - `Recordings`: Concentric record circle in soft rose/red tint.
  - `Summaries`: Document with sparkle in soft lavender tint.
  - `My Notes`: Pencil with sparkle in soft periwinkle/blue tint.
- **Agenda Widget Icons**: Small calendar icon inside `Today` pill, `<` / `>` chevrons, `...` overflow icon.

---

## 6. All Visible Components

1. **Top Header**: `zoom | Workplace`, `Discover products ▾`, `Pricing`, `<`, `>`, Recent History, `Search (Ctrl+K)`, `Admin Center`, `Download`, `Upgrade`, Notifications bell, Profile avatar.
2. **Left Rail**: `Home` (active), `Chat`, `Calendar`, `Contacts`, `More`, `Settings`.
3. **Hero Clock**: `12:21 PM` and `Saturday, December 12`.
4. **Quick Action Row**: `New meeting ▾`, `Join`, `Schedule`, `New note`.
5. **Quick Links Row**: `Recordings`, `Summaries`, `My Notes`.
6. **Agenda Widget**:
   - Date header: `Today, Dec 12 ▾`
   - Controls: `Today` button, `<`, `>`, `...`
   - Event card: `Ujjawal Singh Bisht's Zoom Meeting`, `Now`, `12:00 - 12:30 PM`, `Host: Ujjawal Singh Bisht`, `Start` button.

---

## 7. Interactive Behavior

- **`New meeting ▾` PMI Popover** ([`home-new-meeting-dropdown.png`](file:///mnt/e/Projects/zoom/reference/screenshots/home-new-meeting-dropdown.png)):
  - Clicking the `▾` chevron next to `New meeting` opens a floating white popover card directly below the action.
  - Contains a checkbox for `Use my Personal Meeting ID (PMI)` and a row displaying the PMI (`246 402 7597`) with a right chevron `>` for PMI settings/actions.
- **`Discover products ▾` Mega-Menu** ([`home-discover-dropdown.png`](file:///mnt/e/Projects/zoom/reference/screenshots/home-discover-dropdown.png)):
  - Clicking `Discover products ▾` highlights the trigger pill and opens a multi-column mega-menu overlay.
  - Left column lists 5 categories (`Zoom Workplace` active with `#f2f8ff` fill and `#0d6bde` border, `Zoom Business Services`, `Zoom AI`, `Developers`, `Apps and Integrations`).
  - Center pane shows category title, description with `Learn more` link, and a 2-column grid of product links with blue icons (`Meetings`, `Chat`, `Phone`, `Mail & Calendar`, `Scheduler`, `Canvas`, `Whiteboard`, `Clips`, `Hub`, `Video Management`, `Rooms`, `Workspace Reservation`, `Digital Signage`, `Visitor Management`, `Workvivo`).
  - Right pane features a promotional card (`My Notes, your AI note taker NEW`) with `Learn more`.
  - Bottom bar provides `Install on desktop -> Download center` and `Get in touch -> +1.888.799.9666`.
- **`Today, Dec 12 ▾` Date Picker** ([`home-date-popover.png`](file:///mnt/e/Projects/zoom/reference/screenshots/home-date-popover.png)):
  - Clicking `Today, Dec 12 ▾` flips the chevron to `^` and opens a month-view mini-calendar popover with a top pointer caret.
  - Supports year/month stepping (`<<`, `<`, `>`, `>>`) and day selection; current day (`12`) is highlighted with a soft blue fill (`#f2f8ff`) and blue border (`#0d6bde` / `#a8ccf8`).
- **`Search (Ctrl+K)`**: Global search trigger supporting keyboard shortcut `Ctrl+K` to focus/open search across Workplace.
- **`...` Agenda Menu**: Overflow menu in the agenda sub-toolbar for additional schedule/widget actions.

---

## 8. Hover and Active States

- **Left Rail Active Tab (`Home`)**: Solid `#ffffff` background, `72px × 56px` rounded rectangle with `#0d6bde` focus/active border and `#232333` icon/label. Inactive tabs sit transparently on `#f1f4f6` with `#6e7680` icon/label.
- **Header Trigger Active (`Discover products ▾`)**: Gains a subtle rounded gray pill background (`#dfe3e8` / `#ededf4`) when its mega-menu is open.
- **Mega-Menu Category Active (`Zoom Workplace`)**: `#f2f8ff` background with `1px solid #0d6bde` border and rounded corners.
- **Active/Current Meeting Card**: `#f2f8ff` background with `1px solid #a8ccf8` border, distinguishing the live/upcoming meeting from standard white cards.
- **Primary Buttons (`Upgrade`, `Start`)**: Solid `#0e71eb` fill with `#ffffff` text; secondary `Download` pill uses `#f2f8ff` fill with `#0d6bde` text.

---

## 9. Responsive Behavior

- **Fixed Chrome + Fluid Canvas**: The `64px` top header and `80px` left rail remain fixed in dimension while the white `MainContentCanvas` flexes to fill the remaining viewport.
- **Centered Fixed-Width Content**: The Home workspace centers its `600px`-wide shortcut row and agenda widget horizontally inside `MainContentCanvas`, leaving symmetric horizontal whitespace at `1885px` width and naturally constraining width on narrower viewports without stretching cards excessively.
- **Header Compression**: Center search and right-side utility buttons are separated by flexible space so they adapt smoothly across desktop widths.

---

## 10. Important Differences Between Home and Calendar Pages & Documented Limitations

### Key Differences (Home vs. Calendar)
1. **Content Layout**: Home uses a centered single-column dashboard (`600px` widgets + clock + quick-action squircles), whereas Calendar uses a full-bleed 2-pane split layout (left mini-calendar/calendars sidebar + right full-height hourly time grid).
2. **Primary Navigation State**: On Home, the `Home` rail tab (`72×56px`) is active; on Calendar, the `Calendar` rail tab is active.
3. **Schedule Presentation**: Home shows a compact agenda card list for a single selected day (`Today, Dec 12`) with inline `Start` button; Calendar shows an interactive multi-hour time grid (`Day`, `Work week`, `Week`) with a live current-time line and clickable event blocks that open a `Meeting details` popover.
4. **Action Entry Points**: Home surfaces 4 prominent `56×56px` quick-action squircles (`New meeting ▾`, `Join`, `Schedule`, `New note`) and 3 artifact shortcuts (`Recordings`, `Summaries`, `My Notes`); Calendar surfaces `Connect calendar` and a circular `+` creation button.

### Documented Limitations
- **Capture Viewport**: All Phase 1 inspections were captured at `1885 × 838` desktop resolution; mobile/narrow-breakpoint layouts were not captured in this set.
- **Home Agenda Scope**: The Home agenda widget displays day-by-day items (`Today, Dec 12 ▾` with `<` / `>` stepping) rather than a multi-day grid.
- **Calendar Sub-app Alignment**: Switching to `Calendar` transitions into the `zcal.zoom.us` calendar experience inside the shared Workplace shell, where `Change view` only supports `Day`, `Work week`, and `Week` (no `Month` or `Agenda` view).
