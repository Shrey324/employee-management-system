import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { DashboardLayout } from "../components/DashboardLayout";
import Attendance from "../pages/Attendance";
import AttendanceDetails from "../pages/AttendanceDetails";
import ChangePassword from "../pages/ChangePassword";
import Dashboard from "../pages/Dashboard";
import Departments from "../pages/Departments";
import DepartmentDetails from "../pages/DepartmentDetails";
import EmployeeDetails from "../pages/EmployeeDetails";
import Employees from "../pages/Employees";
import Login from "../pages/Login";
import MyAttendance from "../pages/MyAttendance";
import MyOnboarding from "../pages/MyOnboarding";
import MyProfile from "../pages/MyProfile";
import Onboarding from "../pages/Onboarding";
import OnboardingDetails from "../pages/OnboardingDetails";
import type { UserRole } from "../services/auth.service";
import { ProtectedRoute } from "./ProtectedRoute";

interface RoleProtectedRouteProps {
  allowedRoles: UserRole[];
}

function HomeRedirect() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <p>Loading...</p>;
  }

  const destination = !isAuthenticated
    ? "/login"
    : user?.mustChangePassword
      ? "/change-password"
      : "/dashboard";
  return <Navigate to={destination} replace />;
}

function RoleProtectedRoute({ allowedRoles }: RoleProtectedRouteProps) {
  const { isLoading, user } = useAuth();

  if (isLoading) {
    return <p>Loading...</p>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function AttendancePageForRole() {
  const { isLoading, user } = useAuth();

  if (isLoading) {
    return <p>Loading attendance...</p>;
  }
  if (user?.role === "EMPLOYEE") {
    return <MyAttendance />;
  }
  if (user?.role === "ADMIN" || user?.role === "HR") {
    return <Attendance />;
  }
  return <Navigate to="/dashboard" replace />;
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute passwordChangeOnly />}>
          <Route path="/change-password" element={<ChangePassword />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/attendance" element={<AttendancePageForRole />} />
            <Route element={<RoleProtectedRoute allowedRoles={["ADMIN", "HR"]} />}>
              <Route path="/attendance/:id" element={<AttendanceDetails />} />
              <Route path="/employees" element={<Employees />} />
              <Route path="/employees/:id" element={<EmployeeDetails />} />
              <Route path="/departments" element={<Departments />} />
              <Route path="/departments/:id" element={<DepartmentDetails />} />
              <Route path="/onboarding/:id" element={<OnboardingDetails />} />
              <Route path="/onboarding" element={<Onboarding />} />
            </Route>
            <Route element={<RoleProtectedRoute allowedRoles={["HR", "EMPLOYEE"]} />}>
              <Route path="/my-attendance" element={<MyAttendance />} />
              <Route path="/profile" element={<MyProfile />} />
              <Route path="/my-onboarding" element={<MyOnboarding />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
