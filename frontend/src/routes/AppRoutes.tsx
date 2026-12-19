import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { DashboardLayout } from "../components/DashboardLayout";
import Attendance from "../pages/Attendance";
import AttendanceDetails from "../pages/AttendanceDetails";
import Dashboard from "../pages/Dashboard";
import Departments from "../pages/Departments";
import DepartmentDetails from "../pages/DepartmentDetails";
import EmployeeDetails from "../pages/EmployeeDetails";
import Employees from "../pages/Employees";
import Login from "../pages/Login";
import Onboarding from "../pages/Onboarding";
import OnboardingDetails from "../pages/OnboardingDetails";
import WorkspacePlaceholder from "../pages/WorkspacePlaceholder";
import type { UserRole } from "../services/auth.service";
import { ProtectedRoute } from "./ProtectedRoute";

interface RoleProtectedRouteProps {
  allowedRoles: UserRole[];
}

function HomeRedirect() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <p>Loading...</p>;
  }

  return <Navigate to={isAuthenticated ? "/dashboard" : "/login"} replace />;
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

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route element={<RoleProtectedRoute allowedRoles={["ADMIN", "HR"]} />}>
              <Route path="/attendance/:id" element={<AttendanceDetails />} />
              <Route path="/attendance" element={<Attendance />} />
              <Route path="/employees" element={<Employees />} />
              <Route path="/employees/:id" element={<EmployeeDetails />} />
              <Route path="/departments" element={<Departments />} />
              <Route path="/departments/:id" element={<DepartmentDetails />} />
              <Route path="/onboarding/:id" element={<OnboardingDetails />} />
              <Route path="/onboarding" element={<Onboarding />} />
            </Route>
            <Route element={<RoleProtectedRoute allowedRoles={["EMPLOYEE"]} />}>
              <Route
                path="/profile"
                element={
                  <WorkspacePlaceholder
                    title="My profile"
                    description="Personal profile details will be added in a later step. Your account information is available from the profile menu."
                  />
                }
              />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
