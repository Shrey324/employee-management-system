import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface ProtectedRouteProps {
  passwordChangeOnly?: boolean;
}

export function ProtectedRoute({
  passwordChangeOnly = false,
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <p>Loading...</p>;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (user.mustChangePassword !== passwordChangeOnly) {
    return (
      <Navigate
        to={user.mustChangePassword ? "/change-password" : "/dashboard"}
        replace
      />
    );
  }

  return <Outlet />;
}
