# My Reports Module Redesign & Improvement

## Phase 1 — Assessment (Completed)

### 1.1 Existing Implementation Review

**Frontend:**
- **TeacherReport.jsx**: Simple dashboard showing attendance and salary summary via `StaffSelfSummary` component
- **Navigation**: "My Report" link in TeacherShell (FileText icon)
- **Current Components**: 
  - StaffSelfSummary (attendance + salary details)
  - TeacherAttendance (detailed attendance report)
  - TeacherMarks (includes leave management)

**Backend:**
- **API Endpoints**:
  - `/reports/staff/me` → Returns StaffSelfSummary, ReportSalary, StaffSelfAttendance (all scoped to teacher's own staff record)
  - `/reports/dashboard` → School-wide figures (not relevant for teacher-specific reports)
  - `/reports/teacher/me/dashboard` → Teacher dashboard snapshot (existing but limited)
- **Models**:
  - `StaffSalary`, `StaffAttendance`, `LeaveRequest` support all required data
  - Proper ownership enforcement via `current_user.linked_person_id`
- **Security**: 
  - Backend enforces `require_role(*SELF_ROLES)` for staff reports
  - No staff ID parameters in URLs that could be manipulated
  - All data scoped to teacher's own school via `require_school_scope`

**3.1 Key Gaps Identified:**
1. **Dashboard**: Current TeacherReport page is minimal - needs comprehensive KPI cards and trend visualizations like mockups
2. **Attendance Report**: Exists but lacks:
   - Summary cards with attendance %, present days, etc.
   - Monthly trend visualizations
   - Clear status badges and filters
3. **Salary Report**: 
   - Currently accessed through StaffSelfSummary
   - Needs dedicated page with payslip detail view
4. **Leave Report**:
   - Currently mixed with marks management
   - Needs dedicated page with summary cards and history table
5. **Teaching Activity Report**:
   - Limited to timetable view
   - Needs workload aggregation and visualizations

### 1.2 Technical Feasibility

**Backend:**
- ✅ All required data models exist (`StaffSalary`, `StaffAttendance`, `LeaveRequest`, `TimetableEntry`)
- ✅ Existing API endpoints can be extended or new ones added
- ✅ Ownership enforcement already implemented via `linked_person_id` scoping
- ✅ PDF export for payslips already exists via `salarySlipPdf.js`

**Frontend:**
- ✅ React components exist for most data types (tables, charts, modals)
- ✅ Layout system (TeacherShell, TeacherDashboard) supports new pages
- ✅ API client (`api/reports.js`) already handles `/reports/staff/me` and related endpoints
- ✅ Utility functions for PDF generation (`utils/salarySlipPdf.js`, `utils/staffReportPdf.js`) available

### 1.3 Risk Assessment

| Risk | Impact | Mitigation |
|------|--------|------------|
| Security breach (accessing other teachers' data) | Critical | Enforce strict backend scoping; no frontend staff ID parameters |
| Regression in existing functionality | Medium | Implement new endpoints alongside existing ones; thorough testing |
| Performance issues with large datasets | Medium | Use existing pagination and filtering mechanisms |
| Design implementation complexity | Low | Leverage existing UI components and patterns |

## Phase 2 — Redesign Proposal

### 2.1 Proposed Navigation Structure

```
My Reports
├── Dashboard (new)
├── Attendance Report (enhanced)
├── Salary Report (new dedicated page)
├── Payslip Detail (new modal view)
├── Leave Report (new dedicated page)
├── Teaching Activity Report (new dedicated page)
└── Recent Reports (existing table, enhanced)
```

### 2.2 My Reports Dashboard Design

**Based on mockup rep1.png, rep2.png**

#### Key Components:
1. **KPI Summary Cards** (top row):
   - Attendance Percentage (96.7% - present days: 29, absent days: 1)
   - Present Days (29 of 30 working days)
   - Absent Days (1)
   - Approved Leave Days (2)
   - Latest Salary (₹72,500 - Jan 2025)
   - Teaching Periods (24 per week)

2. **Visualizations**:
   - Attendance Trend chart (line graph showing % over months)
   - Salary Overview with gross/net breakdown
   - Leave Distribution (circular chart showing used/remaining/pending)
   - Teaching Hours trend (weekly hours visualization)

3. **Recent Reports Section**:
   - Table showing report type, period, generated date, actions
   - Supports filtering by date range

4. **Quick Actions**:
   - View Attendance Report
   - View Salary & Payslip Report
   - View Leave Report
   - View Teaching Activity Report

### 2.3 Personal Attendance Report Design

**Based on mockup rep2.png**

#### Components:
1. **Summary Cards**:
   - Total Working Days (22)
   - Present Days (20)
   - Absent Days (1)
   - Approved Leave Days (1)
   - Attendance Percentage (90.91%)

2. **Filters**:
   - Month selector (January, February, etc.)
   - Year selector (2025)
   - Date Range picker (01 Jan 2025 – 31 Jan 2025)

3. **Visualizations**:
   - Attendance Trend line chart (daily status for selected period)
   - Attendance Summary donut chart (Present vs Absent vs Leave)

4. **Attendance Details Table**:
   - Date, Day, Check-in, Check-out, Working Hours, Status
   - Color-coded status badges (Present: green, Absent: red, Leave: yellow)
   - Search by date or status

### 2.4 Salary & Payslip Report Design

#### Components:
1. **Salary Summary**:
   - Latest Salary (₹72,500 - Jan 2025)
   - Gross Salary (₹80,000)
   - Total Deductions (₹7,500)
   - Net Salary (₹72,500)
   - Payment Status (Paid)

2. **Salary History**:
   - Table with period, gross, deductions, net, status, action
   - Filters: month range, payment status

3. **Payslip Detail View**:
   - Modal drawer with:
     - Employee information (name, ID, designation)
     - Salary period details
     - Breakdown (net salary only - no fabricated components)
     - Payment status and date
     - Download button

### 2.5 Leave Report Design

#### Components:
1. **Summary Cards**:
   - Total Leave Allocation (12 days)
   - Used Leave (2 days)
   - Remaining Leave (10 days)
   - Pending Requests (1)
   - Approved Requests (5)
   - Rejected Requests (3)

2. **Filters**:
   - Leave Type dropdown
   - Status filter (Pending, Approved, Rejected)
   - Year selector
   - Date Range picker

3. **History Table**:
   - Leave Type, From Date, To Date, Days, Applied Date, Status
   - Color-coded status badges

4. **Leave Detail Drawer**:
   - When selecting a leave record
   - Full details: type, dates, days, reason, application date, approver info

### 2.6 Teaching Activity & Workload Report Design

#### Components:
1. **Summary Cards**:
   - Assigned Classes (4)
   - Assigned Subjects (3)
   - Weekly Teaching Periods (24)
   - Estimated Teaching Hours/Week (18.0 hrs)

2. **Visualizations**:
   - Weekly teaching periods by weekday (bar chart)
   - Subject-wise teaching distribution (pie chart)
   - Class-wise teaching distribution (bar chart)
   - Monthly teaching activity trend

3. **Workload Table**:
   - Class, Subject, Weekly Periods, Scheduled Hours
   - Filters: subject, class, date range

### 2.7 Report Details and Export

#### Components:
1. **Detail Drawer**:
   - Consistent across all report types
   - White/light background with rounded corners
   - Fixed full-screen dark translucent backdrop
   - Scrollable content with responsive width
   - Close button in top-right

2. **Export Options**:
   - PDF export for all reports (respecting current filters)
   - Excel export for salary history and attendance data
   - Print functionality for detailed views

### 2.8 API Requirements

| Report Type | New Endpoint | Data Returned | Security |
|-------------|--------------|---------------|----------|
| Dashboard | `GET /reports/teacher/me/dashboard` | KPI cards, trend data, recent reports | `require_role("teacher")` + `require_school_scope` |
| Attendance | `GET /reports/attendance` | Summary cards, trend data, detailed table | `require_role("teacher")` + `require_school_scope` |
| Salary | `GET /reports/teacher/salary` | Summary cards, history table | `require_role("teacher")` + `require_school_scope` |
| Payslip | `GET /reports/teacher/payslip/{period}` | Payslip detail view data | `require_role("teacher")` + `require_school_scope` |
| Leave | `GET /reports/teacher/leave` | Summary cards, history table | `require_role("teacher")` + `require_school_scope` |
| Teaching | `GET /reports/teacher/teaching` | Summary cards, workload table | `require_role("teacher")` + `require_school_scope` |

### 2.9 Database Considerations

No new database tables required. All data exists in current models:
- `staff_salaries` → salary data
- `staff_attendance` → attendance data  
- `leave_requests` → leave history
- `timetable_entries` → teaching activity

### 2.10 Implementation Plan

**Phase 1 (2 weeks):**
- Create new API endpoints
- Implement backend logic for dashboard aggregation
- Build new frontend components (Dashboard, Attendance Report, etc.)

**Phase 2 (3 weeks):**
- Develop detailed report pages with visualizations
- Implement payslip detail modal
- Add export functionality

**Phase 3 (1 week):**
- QA testing and bug fixing
- Performance optimization
- Documentation updates

## Phase 3 — Implementation

**Strictly follow the approval process. Do not modify any code until I explicitly approve this proposal.**

After approval, I will:
1. Create the feature branch `codex/my-reports-redesign`
2. Implement the dashboard first (highest visibility)
3. Proceed through each report type systematically
4. Maintain own-record-only security throughout
5. Use existing API patterns and component libraries