import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { FeatureProvider } from "./context/FeatureContext";
import { ParentProvider } from "./context/ParentContext";
import { TeacherProvider } from "./context/TeacherContext";
import ProtectedRoute from "./components/layout/ProtectedRoute";
import FeatureRoute from "./components/layout/FeatureRoute";
import AdminShell from "./components/layout/AdminShell";
import ParentShell from "./components/layout/ParentShell";
import TeacherShell, { TeacherNotificationProvider } from "./components/layout/TeacherShell";
import StaffShell from "./components/layout/StaffShell";

import Login from "./pages/Login";
import PublicWebsite from "./pages/PublicWebsite";
import UserProfile from "./pages/UserProfile";

import ParentHome from "./pages/parent/ParentHome";
import ParentVehicleStatus from "./pages/parent/ParentVehicleStatus";
import ParentAttendance from "./pages/parent/ParentAttendance";
import ParentMarks from "./pages/parent/ParentMarks";
import ParentLeave from "./pages/parent/ParentLeave";
import ParentBarter from "./pages/parent/ParentBarter";
import ParentGallery from "./pages/parent/ParentGallery";
import ParentTimetable from "./pages/parent/ParentTimetable";
import ParentReport from "./pages/parent/ParentReport";
import ParentPerformance from "./pages/parent/ParentPerformance";
import ParentExamSchedule from "./pages/parent/ParentExamSchedule";
import ParentTripHistory from "./pages/parent/ParentTripHistory";
import ParentCommunicationOverview from "./pages/parent/ParentCommunicationOverview";
import ParentAnnouncements from "./pages/parent/ParentAnnouncements";
import ParentNotifications from "./pages/parent/ParentNotifications";
import ParentNotificationPreferences from "./pages/parent/ParentNotificationPreferences";

import TeacherDashboard from "./pages/teacher/TeacherDashboard";
import TeacherAttendance from "./pages/teacher/TeacherAttendance";
import TeacherMarks from "./pages/teacher/TeacherMarks";
import TeacherTimetable from "./pages/teacher/TeacherTimetable";
import TeacherBroadcast from "./pages/teacher/TeacherBroadcast";
import TeacherGallery from "./pages/teacher/TeacherGallery";
import TeacherResources from "./pages/teacher/TeacherResources";
import TeacherReport from "./pages/teacher/TeacherReport";
import TeacherProfile from "./pages/teacher/profile/TeacherProfile";
// My Reports redesign
import MyReportsDashboard from "./pages/teacher/reports/MyReportsDashboard";
import MyReportsAttendance from "./pages/teacher/reports/MyReportsAttendance";
import MyReportsSalary from "./pages/teacher/reports/MyReportsSalary";
import MyReportsLeave from "./pages/teacher/reports/MyReportsLeave";
import MyReportsTeaching from "./pages/teacher/reports/MyReportsTeaching";
import TeacherCommunication from "./pages/teacher/TeacherCommunication";
import TeacherBroadcasts from "./pages/teacher/TeacherBroadcasts";
// Teacher Portal redesign. Legacy routes above stay registered so saved
// links, tests and existing browser sessions keep working unchanged.
import TeacherWorkspace from "./pages/teacher/TeacherWorkspace";
import ClassWorkspace from "./pages/teacher/ClassWorkspace";
import SubjectWorkspace from "./pages/teacher/SubjectWorkspace";
import TeacherAttendanceWorkspace from "./pages/teacher/TeacherAttendanceWorkspace";
import TeacherMarksWorkspace from "./pages/teacher/TeacherMarksWorkspace";
// The redesigned Marks & Examinations workspace replaces both legacy entry
// screens on the visible routes; hidden aliases below keep old deep links to
// the original components addressable without changing their behavior.
import TeacherMarksDashboard from "./pages/teacher/TeacherMarksDashboard";
import TeacherMarksEntry from "./pages/teacher/TeacherMarksEntry";
import TeacherNotifications from "./pages/teacher/TeacherNotifications";
import TeacherClasses from "./pages/teacher/TeacherClasses";
import StudentDirectory from "./pages/teacher/StudentDirectory";

import StaffBroadcast from "./pages/staff/StaffBroadcast";
import StaffGallery from "./pages/staff/StaffGallery";
import StaffReport from "./pages/staff/StaffReport";

import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminClasses from "./pages/admin/AdminClasses";
import AdminAttendance from "./pages/admin/AdminAttendance";
import AdminTimetable from "./pages/admin/AdminTimetable";
import AdminHolidays from "./pages/admin/AdminHolidays";
import AdminGallery from "./pages/admin/AdminGallery";
import AdminSubjects from "./pages/admin/AdminSubjects";
import AdminBroadcast from "./pages/admin/AdminBroadcast";
import AdminStudents from "./pages/admin/AdminStudents";
import AdminStaff from "./pages/admin/AdminStaff";
import AdminRoutes from "./pages/admin/AdminRoutes";
import AdminVehicleMonitoring from "./pages/admin/AdminVehicleMonitoring";
import AdminLeave from "./pages/admin/AdminLeave";
import AdminWebsiteBuilder from "./pages/admin/AdminWebsiteBuilder";
import AdminNotifications from "./pages/admin/AdminNotifications";
import AdminAccounts from "./pages/admin/AdminAccounts";
import AdminReports from "./pages/admin/AdminReports";
import AdminSupport from "./pages/admin/AdminSupport";
import AdminTripHistory from "./pages/admin/AdminTripHistory";
import AdminAcademicCalendar from "./pages/admin/AdminAcademicCalendar";
import AdminExamSettings from "./pages/admin/AdminExamSettings";
import AdminExaminations from "./pages/admin/AdminExaminations";
import AdminMarksEntry from "./pages/admin/AdminMarksEntry";
import AdminPromotion from "./pages/admin/AdminPromotion";
import AdminExamResults from "./pages/admin/AdminExamResults";

import PilotBroadcast from "./pages/pilot/PilotBroadcast";
import PilotLeave from "./pages/pilot/PilotLeave";
import PilotReport from "./pages/pilot/PilotReport";
import PilotTrips from "./pages/pilot/PilotTrips";
import VehicleCurrentStatus from "./pages/pilot/VehicleCurrentStatus";

import MasterSchools from "./pages/master/MasterSchools";
import MasterSystemHealth from "./pages/master/MasterSystemHealth";
import BillingDashboard from "./pages/master/BillingDashboard";
import MasterSupport from "./pages/master/MasterSupport";
import MasterAccounts from "./pages/master/MasterAccounts";

function RootRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const home = {
    parent: "/parent/home",
    teacher: "/teacher/dashboard",
    admin: "/admin/dashboard",
    subadmin: "/admin/dashboard",
    pilot: "/pilot/current-status",
    master: "/master/schools",
    submaster: "/master/schools",
    staff: "/staff/broadcast",
  }[user.role];
  return <Navigate to={home || "/login"} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <FeatureProvider>
          <ToastProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/site/:schoolId" element={<PublicWebsite />} />
            <Route path="/website/:schoolName" element={<PublicWebsite />} />
            <Route path="/" element={<RootRedirect />} />

            {/* Parent */}
            <Route
              path="/parent"
              element={
                <ProtectedRoute roles={["parent"]}>
                  <ParentProvider>
                    <ParentShell />
                  </ParentProvider>
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="home" replace />} />
              <Route path="home" element={<ParentHome />} />
              <Route path="vehicle-status" element={<ParentVehicleStatus />} />
              <Route path="pickdrop" element={<Navigate to="/parent/vehicle-status" replace />} />
              <Route path="trips" element={<ParentTripHistory />} />
              <Route path="attendance" element={<ParentAttendance />} />
              <Route path="timetable" element={<ParentTimetable />} />
              <Route path="marks" element={<ParentMarks />} />
              <Route path="report" element={<ParentReport />} />
              <Route path="exams" element={<ParentExamSchedule />} />
              <Route path="performance" element={<ParentPerformance />} />
              <Route path="leave" element={<ParentLeave />} />
              <Route path="barter" element={<ParentBarter />} />
              <Route path="gallery" element={<ParentGallery />} />
              <Route path="communication" element={<ParentCommunicationOverview />} />
              <Route path="communication/overview" element={<ParentCommunicationOverview />} />
              <Route path="announcements" element={<ParentAnnouncements />} />
              <Route path="notifications" element={<ParentNotifications />} />
              <Route path="notification-preferences" element={<ParentNotificationPreferences />} />
              <Route path="profile" element={<UserProfile />} />
              <Route path="*" element={<Navigate to="/parent/home" replace />} />
            </Route>

            {/* Teacher */}
            <Route
              path="/teacher"
              element={
                <ProtectedRoute roles={["teacher"]}>
                  <TeacherProvider>
                    <TeacherNotificationProvider>
                      <TeacherShell />
                    </TeacherNotificationProvider>
                  </TeacherProvider>
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="workspace" element={<TeacherWorkspace />} />
              <Route path="classes" element={<TeacherClasses />} />
              <Route path="classes/:classId" element={<ClassWorkspace />} />
              <Route path="students" element={<StudentDirectory />} />
              <Route path="students/:studentId" element={<StudentDirectory />} />
              <Route path="subjects/:classId/:subjectId" element={<SubjectWorkspace />} />
              <Route path="academics/attendance" element={<TeacherAttendanceWorkspace />} />
              <Route path="academics/marks" element={<TeacherMarksDashboard />} />
              <Route path="academics/marks/entry/:sessionId" element={<TeacherMarksEntry />} />
              <Route path="notifications" element={<TeacherNotifications />} />
              <Route path="dashboard" element={<TeacherDashboard />} />
              <Route path="attendance" element={<TeacherAttendance />} />
              <Route path="marks" element={<TeacherMarksDashboard />} />
              <Route path="legacy/marks" element={<TeacherMarks />} />
              <Route path="legacy/marks-workspace" element={<TeacherMarksWorkspace />} />
              <Route path="timetable" element={<TeacherTimetable />} />
              <Route path="broadcast" element={<TeacherBroadcast />} />
              <Route path="broadcasts" element={<TeacherBroadcasts />} />
              <Route path="communication" element={<TeacherCommunication />} />
              <Route path="gallery" element={<TeacherGallery />} />
              <Route path="gallery/albums" element={<TeacherGallery view="albums" />} />
              <Route path="resources" element={<TeacherResources view="dashboard" />} />
              <Route path="resources/library" element={<TeacherResources view="library" />} />
              <Route path="resources/upload" element={<TeacherResources view="upload" />} />
              <Route path="resources/uploads" element={<TeacherResources view="uploads" />} />
              <Route path="report" element={<TeacherReport />} />
              <Route path="reports" element={<MyReportsDashboard />} />
              <Route path="reports/attendance" element={<MyReportsAttendance />} />
              <Route path="reports/salary" element={<MyReportsSalary />} />
              <Route path="reports/leave" element={<MyReportsLeave />} />
              <Route path="reports/teaching" element={<MyReportsTeaching />} />
              <Route path="profile" element={<TeacherProfile />} />
              <Route path="*" element={<Navigate to="/teacher/dashboard" replace />} />
            </Route>

            {/* Staff */}
            <Route
              path="/staff"
              element={
                <ProtectedRoute roles={["staff"]}>
                  <StaffShell />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="broadcast" replace />} />
              <Route path="broadcast" element={<StaffBroadcast />} />
              <Route path="gallery" element={<StaffGallery />} />
              <Route path="report" element={<StaffReport />} />
              <Route path="profile" element={<UserProfile />} />
              <Route path="*" element={<Navigate to="/staff/broadcast" replace />} />
            </Route>

            {/* Admin */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute roles={["admin", "subadmin"]}>
                  <AdminShell />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="classes" element={<AdminClasses />} />
              <Route path="attendance" element={<AdminAttendance />} />
              <Route path="timetable" element={<AdminTimetable />} />
              <Route path="holidays" element={<AdminHolidays />} />
              <Route path="subjects" element={<AdminSubjects />} />
              <Route path="gallery" element={<AdminGallery />} />
              <Route path="broadcast" element={<AdminBroadcast />} />
              <Route path="students" element={<AdminStudents />} />
              <Route path="staff" element={<AdminStaff />} />
              <Route path="routes" element={<FeatureRoute feature="route_enabled"><AdminRoutes /></FeatureRoute>} />
              <Route path="vehicle-monitoring" element={<FeatureRoute feature="route_enabled"><AdminVehicleMonitoring /></FeatureRoute>} />
              <Route path="trips" element={<FeatureRoute feature="route_enabled"><AdminTripHistory /></FeatureRoute>} />
              <Route path="leave" element={<AdminLeave />} />
              <Route path="website" element={<Navigate to="/admin/build-your-site" replace />} />
              <Route path="build-your-site" element={<FeatureRoute feature="website_enabled"><AdminWebsiteBuilder /></FeatureRoute>} />
              <Route path="my_website2" element={<Navigate to="/admin/build-your-site" replace />} />
              <Route path="notifications" element={<AdminNotifications />} />
              <Route path="accounts" element={<FeatureRoute feature={["fees_enabled", "salary_enabled"]}><AdminAccounts /></FeatureRoute>} />
              <Route path="reports" element={<AdminReports />} />
              <Route path="support" element={<AdminSupport />} />
              <Route path="academic-calendar" element={<FeatureRoute feature="examinations_enabled"><AdminAcademicCalendar /></FeatureRoute>} />
              <Route path="exam-settings" element={<FeatureRoute feature="examinations_enabled"><AdminExamSettings /></FeatureRoute>} />
              <Route path="examinations" element={<FeatureRoute feature="examinations_enabled"><AdminExaminations /></FeatureRoute>} />
              <Route path="marks-entry" element={<FeatureRoute feature="examinations_enabled"><AdminMarksEntry /></FeatureRoute>} />
              <Route path="promotion" element={<FeatureRoute feature="examinations_enabled"><AdminPromotion /></FeatureRoute>} />
              <Route path="exam-results" element={<FeatureRoute feature="examinations_enabled"><AdminExamResults /></FeatureRoute>} />
              <Route path="profile" element={<UserProfile />} />
              <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
            </Route>

            {/* Pilot */}
            <Route
              path="/pilot/*"
              element={
                <ProtectedRoute roles={["pilot"]}>
                  <Routes>
                    <Route path="current-status" element={<VehicleCurrentStatus />} />
                    <Route path="broadcast" element={<PilotBroadcast />} />
                    <Route path="leave" element={<PilotLeave />} />
                    <Route path="trips" element={<PilotTrips />} />
                    <Route path="report" element={<PilotReport />} />
                    <Route path="profile" element={<UserProfile />} />
                    <Route path="*" element={<Navigate to="/pilot/current-status" replace />} />
                  </Routes>
                </ProtectedRoute>
              }
            />

            {/* Master Admin & Sub-Master: one shared portal — a Sub-Master
                holds Master's whole operational surface, minus the
                Master-only Accounts screen (guarded inside the page). */}
            <Route
              path="/master/*"
              element={
                <ProtectedRoute roles={["master", "submaster"]}>
                  <Routes>
                    <Route path="schools" element={<MasterSchools />} />
                    <Route path="schools/new" element={<MasterSchools initialAddSchoolOpen />} />
                    <Route path="schools/:schoolId" element={<MasterSchools />} />
                    <Route path="billing" element={<BillingDashboard />} />
                    <Route path="system-health" element={<MasterSystemHealth />} />
                    <Route path="support" element={<MasterSupport />} />
                    <Route path="accounts" element={<MasterAccounts />} />
                    <Route path="profile" element={<UserProfile />} />
                    <Route path="*" element={<Navigate to="/master/schools" replace />} />
                  </Routes>
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </ToastProvider>
        </FeatureProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
