# Zoom Workplace Web — Calendar Page Analysis (`zcal.zoom.us`)

**Source**: Phase 1 live browser inspection and reference screenshots (`1885 × 838` viewport) in [`reference/screenshots/`](file:///mnt/e/Projects/zoom/reference/screenshots):
- [`calendar-work-week.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-work-week.png)
- [`calendar-day.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-day.png)
- [`calendar-week.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-week.png)
- [`calendar-view-dropdown.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-view-dropdown.png)
- [`calendar-event-popover.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-event-popover.png)

---

## 1. Complete Component Hierarchy

```text
ZoomWorkplaceAppShell
├── TopHeaderBar (64px height — shared shell)
│   ├── HeaderLeftCluster ("zoom | Workplace", "Discover products ▾", "Pricing")
│   ├── HeaderCenterCluster ("<", ">", Recent History, "Search (Ctrl+K)")
│   └── HeaderRightCluster ("Admin Center", "Download", "Upgrade", Bell, Avatar)
└── AppBody (flex row, below 64px header)
    ├── LeftNavigationRail (80px width — shared shell)
    │   ├── PrimaryNavTabs ("Home", "Chat", "Calendar" [active], "Contacts", "More")
    │   └── BottomPinnedNav ("Settings")
    └── MainContentCanvas (rounded white container, full-bleed 2-pane split)
        ├── CalendarLeftSidebar (vertical pane separated by 1px #dfe3e8 divider)
        │   ├── SidebarTopActions
        │   │   ├── ConnectCalendarButton ("Connect calendar")
        │   │   └── CreateEventPlusButton ("+", circular #0e71eb)
        │   ├── MiniMonthCalendar
        │   │   ├── MiniCalHeader ("<<", "<", "December 2026", ">", ">>")
        │   │   ├── WeekdayHeaderRow ("S M T W T F S")
        │   │   └── MiniCalDateGrid (6-week grid, day 12 circled)
        │   └── CalendarAccountsList
        │       └── CalendarAccountRow (blue radio/checkbox, "US" avatar, "Ujjawal Singh Bisht")
        └── CalendarMainPane (flex-1)
            ├── CalendarToolbar
            │   ├── ToolbarLeftCluster ("Today" pill, "<", ">", "December 2026" / "December 12, 2026")
            │   └── ToolbarRightCluster
            │       ├── RefreshButton (circular arrow)
            │       ├── FilterCalendarButton (3-line funnel)
            │       └── ViewSwitcherDropdown ("Work week ▾" / "Day ▾" / "Week ▾")
            │           └── ViewMenuPopover ("Day", "Work week", "Week")
            └── TimeGridContainer (scrollable hourly grid)
                ├── DayColumnHeaderRow (1 col in Day, 5 cols in Work week, 7 cols in Week)
                ├── TimeGutterColumn ("1 AM" ... "12 PM" ... "5 PM")
                └── DayColumnsGrid
                    ├── CurrentTimeIndicator (orange/red horizontal line + left dot)
                    └── EventBlock ("Ujjawal Singh Bisht's Zo...")
                        └── MeetingDetailsPopover (when event block clicked)
                            ├── PopoverActionHeader (Edit, Delete, "...", Close "×")
                            ├── EventTitle & DateTime ("Saturday December 12, 12:00 - 12:30 PM")
                            ├── PrimaryActions ("Start" button, "Chat" button, "View join info")
                            ├── JoinLinkRow (URL + "▾")
                            ├── InviteesSection ("Ujjawal Singh Bisht (Host)")
                            └── SecondaryRows ("Add attachments", "Create agenda", "Description")
```

---

## 2. Layout Measurements and Positioning

| Region / Element | Observed Measurement / Positioning |
| :--- | :--- |
| **Viewport (reference captures)** | `1885px × 838px` |
| **Top Header Bar** | `64px` fixed height |
| **Left Navigation Rail** | `80px` fixed width; `Calendar` tab is `72px × 56px` |
| **Main Content Canvas** | Rounded white (`#ffffff`) surface filling `calc(100% - 80px)` × `calc(100% - 64px)` |
| **Calendar Left Sidebar** | Fixed-width left pane (~`260px–280px` visually in `1885px` capture) with `1px` right border (`#dfe3e8`) |
| **Create (`+`) Button** | Circular primary button (~`32px–36px` diameter) aligned right in the sidebar top row |
| **Mini Month Calendar** | 7-column grid (`S M T W T F S`), 6 week rows, circular day cells with `12` highlighted |
| **Calendar Toolbar** | Horizontal bar above the column headers (~`56px–64px` height), left-aligned date navigation and right-aligned utility controls |
| **Time Gutter** | Narrow left column (~`56px–64px`) displaying right-aligned hourly labels (`1 AM`, `2 AM`, etc.) |
| **Day Columns** | Equal-width flex columns: `1` column in `Day` (`Sat 12`), `5` columns in `Work week` (`Mon 7`–`Fri 11`), `7` columns in `Week` (`Sun 6`–`Sat 12`) |
| **Event Block** | Positioned vertically by start/end time (`12:00 - 12:30 PM`, half-hour slot height), spanning column width with a `3px–4px` solid blue left accent bar |
| **View Switcher Popover** | Anchored beneath `Work week ▾` / `Day ▾` / `Week ▾` on the top-right of the toolbar |
| **Meeting Details Popover** | Floating card (~`400px–440px` wide) anchored beside the selected event block, overlapping the grid |

---

## 3. Color Palette

All exact hex values observed during Phase 1 inspection:

| Token / Role | Hex Value | Usage on Calendar Page |
| :--- | :--- | :--- |
| **Shell / Chrome Background** | `#f1f4f6` | Top header bar and left navigation rail |
| **Calendar Surface** | `#ffffff` | Left sidebar, time grid canvas, view switcher menu, meeting details popover |
| **Grid & Hairline Borders** | `#dfe3e8` | Sidebar divider, hour/day grid lines, `Today` button border, popover section dividers |
| **Subtle Neutral Fill** | `#ededf4` | Search bar background, `Chat` secondary pill button in popover, hover/active view pill |
| **Primary Brand / Focus Blue** | `#0d6bde` | Active `Calendar` rail tab border, `Connect calendar` link, `View join info`, join URL, `Add attachments`, `Create agenda`, active view checkmark |
| **Primary Action Blue** | `#0e71eb` | `+` create button, `Upgrade` button, `Start` button, active day badge (`12` circle in Day/Week header), event left accent bar, `US` calendar avatar |
| **Current Time Indicator** | `#ff742e` (orange/red-orange) | Horizontal current-time line and left-edge dot across the current day |
| **Primary Ink** | `#232333` | `Workplace` title, `December 2026` headings, popover event title, active labels |
| **Body / Secondary Ink** | `#222325` / `#555b62` | Toolbar date heading (`December 2026`), day column headers (`Mon 7`), invitee name |
| **Muted / Gutter Text** | `#6e7680` | Time gutter labels (`1 AM`, `12 PM`), adjacent-month mini-calendar dates (`29`, `30`, `1`–`9`), inactive rail labels |
| **Soft Blue Tint** | `#f2f8ff` | Selected mini-calendar day (`12`) background, `Download` button fill |
| **Event Block Fill** | `#a8ccf8` | Scheduled event block background in `Week` and `Day` views, selected mini-calendar ring |

---

## 4. Typography

- **Font Stack**: `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`.
- **Hierarchy Observed**:
  - **Toolbar Month/Date Heading (`December 2026` / `December 12, 2026`)**: ~`18px–20px`, Semibold (`600`), `#555b62` / `#232333`.
  - **Popover Event Title (`Ujjawal Singh Bisht's Zoom Meeting`)**: ~`18px–20px`, Bold (`700`), `#232333`.
  - **Sidebar Mini-Calendar Month (`December 2026`)**: ~`13px–14px`, Semibold (`600`), `#232333`.
  - **Day Column Headers (`Mon 7`, `Sat 12`)**: ~`12px–13px`, Medium (`500`), `#555b62` (or `#0d6bde` / `#ffffff` in circle for today).
  - **Time Gutter Labels (`1 AM` – `5 PM`)**: ~`10px–11px`, Regular (`400`), `#6e7680`.
  - **Event Block Label (`Ujjawal Singh Bisht's Zo...`)**: ~`12px`, Medium/Semibold (`500–600`), `#232333`, single-line ellipsis truncation.
  - **Popover Body & Links**: ~`13px–14px`, Regular (`400`) for metadata (`Saturday December 12, 12:00 - 12:30 PM`, `Host`), Medium (`500`) for action links (`View join info`, `Add attachments`, `Create agenda`).

---

## 5. Icons and Assets

- **Shared Shell Assets**: `zoom` vector wordmark, `Workplace`, header icons, and rail icons (`Calendar` active).
- **Sidebar Icons**:
  - `Connect calendar`: Blue calendar-with-link icon.
  - `+` button: White plus glyph inside `#0e71eb` circle.
  - Mini-calendar navigation: `<<`, `<`, `>`, `>>` chevrons.
  - Calendar list item: Blue radio/selection ring + circular `US` initials avatar (`#0e71eb`).
- **Toolbar Icons**:
  - `Today`: Small calendar icon inside pill button.
  - Navigation: `<` and `>` chevrons.
  - Refresh: Circular reload arrow.
  - Filter calendar: 3-line descending funnel icon.
  - View Switcher: Down chevron `▾`; dropdown items include `Day` (horizontal single-day icon), `Work week` (5-bar icon), `Week` (7-bar icon), and blue checkmark `✓`.
- **Meeting Details Popover Icons**:
  - Top bar: Pencil (Edit), Trash can (Delete), `...` (More), `×` (Close).
  - Details: Clock, Video camera (inside `Start` button), Chat bubble (inside `Chat` button), Map pin (join URL), People/Invitees, User avatar photo, Paperclip (`Add attachments`), Document (`Create agenda`), Paragraph lines (`Description`).

---

## 6. All Visible Components

1. **Shared Top Header & Left Rail** (`Calendar` tab active).
2. **Calendar Left Sidebar**:
   - `Connect calendar` button + `+` create button.
   - `December 2026` mini month calendar with day `12` highlighted.
   - Calendar list showing `Ujjawal Singh Bisht` (`US`).
3. **Calendar Toolbar**:
   - `Today` button, `<`, `>`, active date title (`December 2026` or `December 12, 2026`).
   - Refresh button, Filter calendar button, View switcher (`Work week ▾` / `Day ▾` / `Week ▾`).
4. **Hourly Time Grid**:
   - Day column headers, hourly gutter, grid lines, current-time indicator line, and event block (`Ujjawal Singh Bisht's Zo...`).
5. **Overlays**:
   - `Change view` dropdown (`Day`, `Work week`, `Week`).
   - `Meeting details` popover (`Start`, `Chat`, `View join info`, join URL, `Invitees`, `Add attachments`, `Create agenda`, `Description`).

---

## 7. Interactive Behavior

- **View Switcher (`Day` / `Work week` / `Week`)** ([`calendar-view-dropdown.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-view-dropdown.png), [`calendar-day.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-day.png), [`calendar-week.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-week.png)):
  - Clicking the view dropdown opens a floating menu with 3 options: `Day`, `Work week`, and `Week`.
  - Selecting `Day` switches the toolbar heading to `December 12, 2026` and renders a single column (`Sat 12` with `12` in a solid `#0e71eb` circle).
  - Selecting `Work week` renders 5 weekday columns (`Mon 7`–`Fri 11`) with heading `December 2026`.
  - Selecting `Week` renders 7 columns (`Sun 6`–`Sat 12`) with heading `December 2026` and displays Saturday's `12:00 - 12:30 PM` event block and current-time line.
- **`+` Create Menu**: Clicking the blue `+` button in the left sidebar initiates event/calendar creation actions.
- **`Filter calendar` Menu**: Clicking the 3-line funnel icon in the top-right toolbar toggles/opens calendar filtering options.
- **`Meeting details` Popover** ([`calendar-event-popover.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-event-popover.png)):
  - Clicking an event block on the grid opens the `Meeting details` card with Edit/Delete/More/Close controls, `Start` and `Chat` buttons, expandable `View join info` and join URL (`▾`), `Invitees` list, and `Add attachments` / `Create agenda` / `Description` rows.
- **Mini-Calendar & Toolbar Date Navigation**: Clicking `<` / `>`, `Today`, or any day in the mini-calendar updates the active date range in the main grid.

---

## 8. Hover and Active States

- **Left Rail Active Tab (`Calendar`)**: `#ffffff` background, `72px × 56px` rounded rectangle with `#0d6bde` border and `#232333` icon/label.
- **View Switcher Active Trigger**: Pill border highlights in `#0d6bde` when open (`Day ▾`, `Week ▾` in [`calendar-day.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-day.png) and [`calendar-week.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-week.png)) vs. subtle `#ededf4` fill in [`calendar-view-dropdown.png`](file:///mnt/e/Projects/zoom/reference/screenshots/calendar-view-dropdown.png).
- **View Menu Active Option**: Blue checkmark (`✓`) next to the currently selected view (`Work week`, `Day`, or `Week`).
- **Today Column Header**: `Sat` in blue (`#0d6bde` / `#0e71eb`) and `12` inside a solid `#0e71eb` circle with `#ffffff` text.
- **Mini-Calendar Active Day (`12`)**: `#f2f8ff` circular fill with `#a8ccf8` / `#0d6bde` ring and `#0d6bde` text.
- **Event Block**: `#a8ccf8` fill with solid `#0e71eb` left border bar.

---

## 9. Responsive Behavior

- **Full-Bleed Time Grid**: Unlike Home's `600px` centered column, Calendar's main pane expands to fill the entire remaining width and height of `MainContentCanvas`.
- **Flexible Day Columns**: Day columns divide the available grid width evenly (`1` column in `Day`, `5` in `Work week`, `7` in `Week`), causing event titles to truncate with ellipsis (`Ujjawal Singh Bisht's Zo...`) in narrower 7-day `Week` columns while expanding in `Day` view.
- **Independent Vertical Scrolling**: The hourly time grid scrolls vertically within the main pane while keeping the top header, left rail, sidebar, toolbar, and day column headers anchored.

---

## 10. Important Differences Between Home and Calendar Pages & Documented Limitations

### Key Differences (Calendar vs. Home)
1. **Layout Paradigm**: Calendar replaces Home's centered `600px` widget stack with a full-bleed 2-pane split (mini-calendar sidebar + multi-column hourly time grid).
2. **Creation & Filtering Controls**: Calendar introduces `Connect calendar`, the circular `+` creation button, `Refresh`, and `Filter calendar` in place of Home's `56×56px` quick-action squircles and `Recordings` / `Summaries` / `My Notes` cards.
3. **Event Interaction**: Home displays a single-day agenda card with an inline `Start` button; Calendar displays time-positioned blocks on an hourly grid with a live current-time line and a rich `Meeting details` popover (`Edit`, `Delete`, `Start`, `Chat`, `View join info`, `Invitees`, `Add attachments`, `Create agenda`, `Description`).
4. **Today Indicator**: Home highlights the current meeting card in `#f2f8ff` with a `Now` badge; Calendar highlights today's date (`Sat 12`) in the column header and draws an orange/red-orange current-time horizontal rule across the grid.

### Documented Limitations
- **View Options (`Change view`)**: Zoom Web Calendar (`zcal.zoom.us`) only offers **`Day`**, **`Work week`**, and **`Week`** in the view switcher. **`Month`** and **`Agenda`** views are **not present** in `zcal.zoom.us`.
- **Work Week Weekend Visibility**: In `Work week` view (`Mon 7`–`Fri 11`), Saturday's event (`Dec 12`) is not visible until switching to `Day` or `Week` view.
- **Capture Viewport**: All Phase 1 inspections were captured at `1885 × 838` desktop resolution; responsive sidebar collapse at smaller widths was not captured.
