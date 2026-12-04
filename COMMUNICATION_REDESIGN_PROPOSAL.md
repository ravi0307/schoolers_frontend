# Communication & Notifications Module Redesign Proposal
## Phase 2: Redesign Documentation

**Date**: December 2, 2026  
**Portal**: Blue Horizon Academy Teacher Portal  
**Branch**: `feat/teacher-communication-redesign`  
**Status**: Implemented in PR #169 — the navigation, dashboard, broadcast list, composer and drawer workflows described below are live; items not yet implemented are explicitly marked as future work

---

## Executive Summary

This document describes the redesign of the Teacher Portal's Communication & Notifications module. The pre-PR baseline is functional but presented opportunities for enhanced usability, visual consistency, and workflow optimization. All changes integrate with the existing backend API (`/broadcasts`, `/teacher-notifications`) without requiring backend modifications.

> **Implementation status**: This PR ships the navigation changes, the Communication Dashboard, the Broadcasts list page, the composer with drafts, and the drawer-based detail views. Sections marked **Future proposal** (scheduling, shortcuts, recipient analytics) remain proposals and are not part of this PR.

---

## 1. Navigation Structure

### Pre-PR Baseline (before this PR)
```
Communication (Sidebar Section)
├── Broadcast (Megaphone icon)
│   └── /teacher/broadcast
└── Notifications (Bell icon with unread badge)
    └── /teacher/notifications
```

### Implemented in This PR
```
Communication (Sidebar Section)
├── Dashboard (Bell icon with unread badge)
│   └── /teacher/communication
├── Broadcasts (Megaphone icon)
│   └── /teacher/broadcasts
└── Notifications (Bell icon)
    └── /teacher/notifications
```

**Rationale**: 
- Adds a Communication Dashboard hub page for at-a glance metrics
- Changes "Broadcast" to "Broadcasts" for consistency with "Notifications"
- Moves Broadcasts to a dedicated page showing sent broadcasts
- Keeps `/teacher/broadcast` as a lightweight "Create New" shortcut route

---

## 2. Communication Dashboard Proposal

### Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  Header: Communication Dashboard · 5 unread                    │
├───────────────────────────────┬─────────────────────────────────┤
│  Quick Actions Card           │  Activity Summary Card          │
│  ┌───────────────────────┐    │  ┌────────────────────────────┐ │
│  │ + New Broadcast       │    │  │ Sent: 12 this week         │ │
│  │ Create Notification   │    │  │ Drafts: 3 pending          │ │
│  │ Send Reminder         │    │  │ Unread: 5 (you)            │ │
│  │ View All Sent         │    │  │ Last 24h: 8 new            │ │
│  └───────────────────────┘    │  └────────────────────────────┘ │
├───────────────────────────────┼─────────────────────────────────┤
│  Recent Activity Feed         │                                  │
│  ┌─────────────────────────┐ │                                  │
│  │ [Bell] New notification │ │                                  │
│  │   from Admin re: exam   │ │                                  │
│  │   2 hours ago           │ │                                  │
│  │                         │ │                                  │
│  │ [Bell] School council   │ │                                  │
│  │   meeting announced     │ │                                  │
│  │   Yesterday             │ │                                  │
│  └─────────────────────────┘ │                                  │
└───────────────────────────────┴─────────────────────────────────┘
```

### Key Metrics
- **Unread notifications**: Real-time count from `/teacher-notifications/unread-count`
- **This week's broadcasts**: Count of broadcasts created in last 7 days
- **Drafts pending**: Broadcasts with `publication_status = "draft"`
- **Notifications sent**: Total notifications received last 24h

---

## 3. Broadcast Creation Workflow

### Current Workflow (TeacherBroadcast.jsx)
```
1. User clicks "+ New Broadcast"
2. Modal form appears with:
   - Audience selection (school/class)
   - Class selector (if class scope)
   - Rich text editor (message)
3. Submit → API POST /broadcasts
4. Form closes, list refreshes
```

### Proposed Workflow (Enhanced)
```
1. User navigates to /teacher/broadcast
2. Page Header with "Create Broadcast" action button
3. Full-page form with:
   - Scope selection with visual icons
   - Class selector with autocomplete
   - Rich text editor with toolbar enhancements
   - Preview toggle
   - Scheduled send option
4. Submit → API POST /broadcasts
5. Success confirmation toast → redirect to Sent Broadcasts
```

#### Scope Selection UI
```
┌─────────────────────────────────────────┐
│  Audience Scope                         │
├─────────────────────────────────────────┤
│  ○ Entire School                        │
│      Send to all teachers, students,    │
│      and staff                            │
│                                           │
│  ● Specific Class                       │
│      ┌─────────────────────┐             │
│      │ Math 10A          ▼ │             │
│      └─────────────────────┘             │
│                                           │
│  ○ My Route                               │
│      Bus #24 (Route ID: 24)               │
│                                           │
│  ○ Pilots                                 │
│      Transport pilots and assistants      │
│                                           │
│  [Requires school_broadcast permission]   │
└─────────────────────────────────────────┘
```

**Note**: School-wide broadcasts require `school_broadcast` permission (enforced server-side).

#### Rich Text Editor Enhancements
- **Toolbar icons**: Bold (B), Italic (I), Underline (U), Lists, Color picker, Image upload
- **Image support**: Drag-and-drop, 5MB limit, auto-sanitize
- **Character count**: Real-time word/character counter
- **Plain text toggle**: Switch between rich and plain text

---

## 4. Sent Broadcasts Layout

### Current State
Single page with:
- Search input
- Audience filter (all/school/class/role)
- Sort selector
- Two-column layout: "Posted" (outgoing) and "Received" (incoming)
- Expandable rows

### Proposed Layout
```
┌─────────────────────────────────────────────────────────────────┐
│  Header: Broadcasts · 24 sent                                  │
│  Action: [+ New Broadcast]                                     │
├─────────────────────────────────────────────────────────────────┤
│  Filters:                                                      │
│  ┌───────────────────────────────────────────────────────────┐│
│  │ Search: [_____________]  [Search] [Reset]                 ││
│  │ Scope: [All]  Date: [Last 7 days]  Status: [Active]        ││
│  └───────────────────────────────────────────────────────────┘│
├─────────────────────────────────────────────────────────────────┤
│  Sent Broadcasts                                                 │
│  ┌─────────────────────────────────────────────────────────────┐
│  │  📣  Assembly 2024 - Important Notice                          │
│  │      From: Teacher - John Smith · Class: Math 10A · Jan 15   │
│  │      Status: Published · Recipients: 28 students             │
│  │      [View] [Edit] [Schedule]                                │
│  │                                                            │
│  │  📣  Parent-Teacher Conference                                │
│  │      From: Teacher - John Smith · School-wide · Jan 10       │
│  │      Status: Draft · [Save] [Publish]                        │
│  └─────────────────────────────────────────────────────────────┘
│  Pagination: 1 of 3 pages                                       │
└─────────────────────────────────────────────────────────────────┘
```

### Draft Broadcasts Section
- Separate tab or collapsible section for drafts
- Visual indicator (draft badge)
- Quick action: "Publish" button inline

---

## 5. Recipient Selection Workflow

### Permission Matrix
| Role | School-wide | Class | Route | Pilot |
|------|-------------|-------|-------|-------|
| Admin | ✓ | ✓ | ✓ | ✓ |
| Sub-Admin | ✓ | ✓ | ✓ | ✓ |
| Staff | ✓ | ✓ | ✓ | ✓ |
| Teacher | Limited* | ✓ | ✗ | ✗ |
| Pilot | Limited* | ✗ | ✓ | ✓ |

*Teacher requirement: `school_broadcast` permission for school-wide

### Class Selection Enhancement
- **Current**: Simple dropdown with class names
- **Proposed**: Searchable dropdown with class metadata
  ```
  Math 10A • John Smith • 28 students
  English 11B • Sarah Lee • 32 students
  ```

### Route/Pilot Selection (Future Enhancement)
When route-based broadcasts are needed:
- Route selector with bus number and area
- Pilot roster display with availability

---

## 6. Notification Inbox Layout

### Current Layout
- Three-column filter area (search, status, priority)
- List view with expandable items
- Read/Unread pills
- Mark read/unread buttons

### Proposed Layout
```
┌─────────────────────────────────────────────────────────────────┐
│  Header: Notifications · 3 unread                               │
│  Action: [Mark all read]                                         │
├─────────────────────────────────────────────────────────────────┤
│  Filters:                                                      │
│  ┌───────────────────────────────────────────────────────────┐│
│  │ [Search...]           [Status: All v]    [Priority: All v] ││
│  └───────────────────────────────────────────────────────────┘│
├─────────────────────────────────────────────────────────────────┤
│  My inbox                                                      │
│  ┌─────────────────────────────────────────────────────────────┐
│  │ [Bell icon]  Assembly 2024                                  │
│  │              Exam schedule for Term 2                     │
│  │              Jan 15 · General · Read                      │
│  │  [Mark unread]                                              │
│  │                                                            │
│  │ [Bell icon]  New policy update                             │
│  │              Please review the dress code policy          │
│  │              Jan 14 · Administration · Unread [2h ago]    │
│  │  [Mark read] [View]                                       │
│  └─────────────────────────────────────────────────────────────┘
│  Pagination controls                                           │
└─────────────────────────────────────────────────────────────────┘
```

### Enhanced Filter Row
- **Search**: Instant search with clear button
- **Status**: Dropdown - All / Unread / Read / Archived
- **Priority**: Dropdown - All / Urgent / High / Normal / Low
- **Apply/Reset**: Immediate application (no submit button needed)

---

## 7. Broadcast Details Drawer Design

### Current Implementation
Expanded row within the broadcast list - inline expansion.

### Proposed Implementation
Modal overlay drawer (similar to AdminNotifications pattern):

```
┌─────────────────────────────────────────────────────────────────┐
│  Broadcast Details                                    [× Close]│
├─────────────────────────────────────────────────────────────────┤
│  Assembly 2024 - Important Notice                              │
│  ┌───────────────────────────────────────────────────────────┐│
│  │ 📣  Announcement                                           ││
│  │ From: John Smith (Teacher)                                ││
│  │ To: Math 10A Class                                        ││
│  │ Sent: January 15, 2024 10:30 AM                          ││
│  │ Status: Published                                         ││
│  │ Recipients: 28 students                                   ││
│  └───────────────────────────────────────────────────────────┘│
├─────────────────────────────────────────────────────────────────┤
│  Message:                                                      │
│  Class, please note that the upcoming assembly on Thursday   │
│  will cover the school's history and traditions. Students   │
│  should come prepared with their notebooks.                  │
│                                                              │
│                                                              │
├─────────────────────────────────────────────────────────────────┤
│  [Edit] [Schedule] [Delete]                                   │
└─────────────────────────────────────────────────────────────────┘
```

**Accessibility**: ESC key closes, click outside closes, proper ARIA labels.

---

## 8. Notification Details Drawer Design

### Current Implementation
Expanded row with message text below row.

### Proposed Implementation
Side-drawer pattern:

```
┌───────────────────────────┬─────────────────────────────────────┐
│                          │  Notification Details               │
│  Notification List       │  ┌───────────────────────────────┐  │
│  ┌────────────────────┐  │  │ [Bell] Event Announcement     │  │
│  │ [Bell] Assembly    │  │  │ From: Admin - Sarah Chen       │  │
│  │   2024              │  │  │ To: School-wide                │  │
│  │   General · Read   │  │  │ │ Jan 15, 2024 9:00 AM         │  │
│  │                    │  │  └───────────────────────────────┘  │
│  │ [Bell] New policy │  │                                     │
│  │   update            │  │  Message:                         │
│  │   Admin · Unread  │  │  Please note the updated dress code│
│  └────────────────────┘  │  policy has been revised. Review   │
│                          │  in the student handbook under...  │
│                          │  [View policy document]            │
│                          │                                    │
│                          │  [Mark unread] [Go to source]     │
│                          │                                    │
└───────────────────────────┴─────────────────────────────────────┘
```

**Features**:
- Deep link to source page if available
- Category-based color coding
- Mark read/unread toggle
- Time-ago display with full timestamp on hover

---

## 9. Permission Matrix

### Broadcast Permissions

| Action | Teacher | Admin | Sub-Admin | Staff | Pilot |
|--------|---------|-------|-----------|-------|-------|
| Create broadcast (class) | ✓ Own classes | ✓ | ✓ | ✓ | ✗ |
| Create broadcast (school) | ✓* school_broadcast | ✓ | ✓ | ✓ | ✓ |
| Create broadcast (route) | ✗ | ✓ | ✓ | ✓ | ✓ |
| Create broadcast (pilot) | ✗ | ✓ | ✓ | ✓ | ✓ |
| Edit broadcast | ✓ Own drafts | ✓ | ✓ | Own broadcasts | ✓ |
| Delete broadcast | ✓ Own drafts | ✓ | ✗ | Own broadcasts | ✓ |

*Teacher requires explicit `school_broadcast` permission. Teachers edit and delete only their own drafts; published broadcasts become read-only for the teacher once sent.

### Notification Permissions

| Action | Teacher | Admin | Sub-Admin | Staff |
|--------|---------|-------|-----------|-------|
| View notifications | ✓ Own inbox | ✓ All | ✓ All | ✓ All |
| Mark read/unread | ✓ Own | ✓ | ✓ | ✓ |
| Mark all read | ✓ Own | ✓ | ✓ | ✓ |
| Delete notification | ✗ | ✓ | ✓ | ✓ |

---

## 10. Testing Strategy

### Unit Tests
- **Broadcast creation**: Valid/invalid scopes, permission checks
- **Notification filtering**: Category, priority, read_status combinations
- **Recipient validation**: Class membership, school permission

### Integration Tests
- **End-to-end broadcast flow**: Create → List → View details → Edit
- **Notification actions**: Mark read/unread, bulk operations
- **Permission boundaries**: Cross-school access attempts

### UI Tests
Based on existing patterns in `tests/teacher-portal.test.mjs`:

```javascript
// Example test structure (tests/teacher-communication-ui.test.mjs)
test("broadcast page provides create form and sent list", () => {
  const page = fs.readFileSync("src/pages/teacher/TeacherBroadcasts.jsx");
  assert.match(page, /scope.*school.*class/);
  assert.match(page, /richTextToPlainText/);
  // ... assertions
});

test("notifications page supports search and mark read", () => {
  const page = fs.readFileSync("src/pages/teacher/TeacherNotifications.jsx");
  assert.match(page, /read_status.*filter/);
  // ... assertions
});
```

### Accessibility Tests
- Keyboard navigation (Tab, Enter, Escape)
- Screen reader labels (aria-label, aria-labelledby)
- Color contrast ratios (WCAG 2.1 AA)

---

## 11. Phased Implementation Plan

### Phase 1: Foundation — ✅ Shipped in this PR
- [x] Create new route `/teacher/communication` for dashboard
- [x] Create new route `/teacher/broadcasts` for sent broadcasts list
- [x] Implement Communication Dashboard page
- [x] Refactor TeacherBroadcast.jsx into separate Create/Sent components
- [x] Add unit tests for new routes

### Phase 2: UI Enhancement — ✅ Shipped in this PR
- [x] Implement enhanced broadcast creation form
- [x] Add scope selection with permission warnings
- [x] Implement Drafts management
- [x] Enhance notification filters UI
- [x] Implement drawer-based detail views

### Phase 3: Integration & Polish — ✅ Shipped in this PR
- [x] Update navigation in TeacherShell.jsx
- [x] Add unread count management
- [x] Implement deep linking for notifications
- [ ] Add keyboard shortcuts (future proposal)
- [x] Final accessibility audit

### Phase 4: Testing & Release — Mostly shipped
- [x] Full integration testing
- [ ] Cross-browser testing (Chrome, Firefox, Safari) — remaining work
- [ ] Performance benchmarking — remaining work
- [x] Documentation update
- [ ] Merge to main — PR #169 in review

---

## 12. API Integration Reference

### Endpoints in Use
- `POST /broadcasts` - Create broadcast
- `GET /broadcasts` - List broadcasts (scoped to user)
- `PATCH /broadcasts/{id}` - Update draft
- `DELETE /broadcasts/{id}` - Delete broadcast
- `GET /teacher-notifications/unread-count` - Badge count
- `GET /teacher-notifications` - Notification list
- `PATCH /teacher-notifications/{id}/read` - Mark read
- `PATCH /teacher-notifications/{id}/unread` - Mark unread
- `PATCH /teacher-notifications/read-all` - Mark all read

### Request/Response Schemas
All schemas defined in `schemas.py`:
- `BroadcastCreate`: { scope, class_id, route_id, message }
- `BroadcastRead`: Full broadcast with sender info
- `TeacherNotificationList`: Paginated list with total count
- `TeacherNotificationRecord`: Single notification details

---

## 13. Risk Assessment & Mitigation

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Permission bypass | Low | Critical | Server-side validation always primary |
| Broadcast spam | Medium | High | Draft workflow + confirmation |
| Notification overload | Medium | Medium | Draft notifications system |
| Performance (large lists) | Low | Medium | Pagination + virtual scrolling option |
| Mobile responsiveness | Low | Medium | Responsive grid, collapsible sections |

---

## 14. Success Metrics

- **Usability**: Time to create broadcast reduced by 30%
- **Adoption**: >80% of teachers using broadcast within 2 weeks
- **Support tickets**: Communication-related tickets reduced by 50%
- **Accessibility**: WCAG 2.1 AA compliance score >= 95%

---

## 15. Design Assets

### Color Tokens (from TeacherDashboard.module.css)
```css
--td-teal: #0a6b67;           /* Primary teal */
--td-teal-soft: #e4f5f3;      /* Teal background */
--td-navy: #102f3f;           /* Dark teal/slate */
--td-muted: #4f6675;          /* Muted text */
--td-blue: #2563eb;           /* Links/action */
--td-green: #15803d;          /* Success */
--td-red: #dc2626;            /* Destructive */
```

### Typography Scale
- Headings: `scr-title` class (font-size: 1.5rem, font-weight: 600)
- Body: Base font-size (1rem), line-height 1.5
- Metadata: `scr-sub` class (font-size: 0.875rem, color: muted)

---

## 16. Open Questions

1. **Notification categories**: Should we expose `category` field for filtering?
   - Backend supports categories: `general`, `academic`, `events`, `holidays`, `transport`, `administration`
   - Recommendation: Add category dropdown for notifications

2. **Scheduled broadcasts**: Does backend support scheduling?
   - No scheduling endpoint currently exists
   - Document as future enhancement

3. **Bulk actions**: Mark multiple notifications as read?
   - No bulk endpoint in current API
   - Recommend for future enhancement

---

## Implementation Status & Remaining Work

**Status**: Implemented in PR #169 (stakeholder review completed; shipped behind the Phase 2 rollout)

### Delivered in this PR
- [x] Communication Dashboard (`/teacher/communication`)
- [x] New routes `/teacher/communication` and `/teacher/broadcasts`
- [x] Drawer-based detail views for broadcasts and notifications
- [x] Permission warning UI for school-wide broadcasts
- [x] Phased rollout plan

### Future proposals (not in this PR)
- Scheduled broadcasts — no scheduling endpoint exists in the backend
- Keyboard shortcuts for inbox navigation
- Cross-browser and performance benchmarking pass

---

*Document prepared by: Repository Assessment Phase complete*
*Implementation: Shipped in PR #169 — see "Implementation Status & Remaining Work" above*