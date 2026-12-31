import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import type { UserRole } from "../services/auth.service";
import "./DashboardLayout.css";

type NavigationIconName = "attendance" | "dashboard" | "employees" | "profile";

interface NavigationItem {
  label: string;
  to: string;
  icon: NavigationIconName;
}

interface HrNavigationSection {
  id: "hr-management" | "my-space";
  label: string;
  items: NavigationItem[];
}

interface EmployeeProfileResponse {
  data: {
    firstName: string;
    lastName: string;
  };
}

export interface DashboardOutletContext {
  displayName: string;
}

const roleLabels: Record<UserRole, string> = {
  ADMIN: "Administrator",
  HR: "Human Resources",
  EMPLOYEE: "Employee",
};

function NavigationIcon({ name }: { name: NavigationIconName }) {
  const paths: Record<NavigationIconName, string> = {
    attendance: "M12 8v4l2.5 2.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
    dashboard: "M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z",
    employees:
      "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
    profile:
      "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  };

  return (
    <svg
      aria-hidden="true"
      className="dashboard-nav-icon"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d={paths[name]}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function getDisplayInitials(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  return initials || "T";
}

function getPageTitle(pathname: string, role?: UserRole): string {
  if (pathname === "/my-attendance") return "My Attendance";
  if (pathname === "/attendance" || pathname.startsWith("/attendance/")) {
    return pathname === "/attendance" && role === "EMPLOYEE"
      ? "My Attendance"
      : "Attendance Management";
  }
  if (pathname === "/employees") return "Employee management";
  if (pathname === "/departments" || pathname.startsWith("/departments/")) {
    return "Departments";
  }
  if (pathname === "/profile") return "My profile";
  if (pathname === "/my-onboarding") return "My Onboarding";
  return "Dashboard";
}

function isRouteOrChild(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

function NavigationLinks({
  items,
  label,
  onNavigate,
  hidden = false,
}: {
  items: NavigationItem[];
  label: string;
  onNavigate: () => void;
  hidden?: boolean;
}) {
  return (
    <nav
      aria-label={label}
      className="dashboard-navigation"
      hidden={hidden}
    >
      {items.map((item) => (
        <NavLink
          className={({ isActive }) =>
            `dashboard-nav-link${isActive ? " is-active" : ""}`
          }
          key={item.to}
          onClick={onNavigate}
          to={item.to}
        >
          <NavigationIcon name={item.icon} />
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [employeeName, setEmployeeName] = useState<string | null>(null);
  const [profileNameError, setProfileNameError] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [hrManagementExpanded, setHrManagementExpanded] = useState(true);
  const [mySpaceExpanded, setMySpaceExpanded] = useState(true);

  useEffect(() => {
    let active = true;
    setEmployeeName(null);
    setProfileNameError(false);

    if (user?.employeeId) {
      void api
        .get<EmployeeProfileResponse>("/employees/me")
        .then(({ data }) => {
          if (active) {
            const fullName = `${data.data.firstName} ${data.data.lastName}`.trim();
            setEmployeeName(fullName || null);
          }
        })
        .catch(() => {
          if (active) {
            setProfileNameError(true);
          }
        });
    }

    return () => {
      active = false;
    };
  }, [user?.employeeId]);

  useEffect(() => {
    setMobileNavigationOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (user?.role !== "HR") return;

    const managementRoutes = [
      "/dashboard",
      "/employees",
      "/attendance",
      "/onboarding",
      "/departments",
    ];
    const mySpaceRoutes = ["/my-attendance", "/profile", "/my-onboarding"];

    if (managementRoutes.some((route) => isRouteOrChild(location.pathname, route))) {
      setHrManagementExpanded(true);
    }
    if (mySpaceRoutes.some((route) => isRouteOrChild(location.pathname, route))) {
      setMySpaceExpanded(true);
    }
  }, [location.pathname, user?.role]);

  const displayName = employeeName ?? user?.email ?? "Team member";
  const roleLabel = user ? roleLabels[user.role] : "Team member";
  const navigationItems: NavigationItem[] = [
    { label: "Dashboard", to: "/dashboard", icon: "dashboard" },
  ];

  if (user?.role === "ADMIN" || user?.role === "HR") {
    navigationItems.push({
      label: "Employee management",
      to: "/employees",
      icon: "employees",
    });
    navigationItems.push({
      label: "Departments",
      to: "/departments",
      icon: "employees",
    });
    navigationItems.push({
      label: "Attendance",
      to: "/attendance",
      icon: "attendance",
    });
    navigationItems.push({
      label: "Onboarding",
      to: "/onboarding",
      icon: "employees",
    });
  }

  if (user?.role === "HR" || user?.role === "EMPLOYEE") {
    navigationItems.push({
      label: "My Attendance",
      to: user.role === "EMPLOYEE" ? "/attendance" : "/my-attendance",
      icon: "attendance",
    });
    navigationItems.push({
      label: "My Onboarding",
      to: "/my-onboarding",
      icon: "employees",
    });
    navigationItems.push({
      label: "My profile",
      to: "/profile",
      icon: "profile",
    });
  }

  const hrNavigationSections: HrNavigationSection[] = [
    {
      id: "hr-management",
      label: "HR MANAGEMENT",
      items: [
        { label: "Dashboard", to: "/dashboard", icon: "dashboard" },
        { label: "Employees", to: "/employees", icon: "employees" },
        { label: "Attendance", to: "/attendance", icon: "attendance" },
        { label: "Onboarding", to: "/onboarding", icon: "employees" },
        { label: "Departments", to: "/departments", icon: "employees" },
      ],
    },
    {
      id: "my-space",
      label: "MY SPACE",
      items: [
        { label: "My Attendance", to: "/my-attendance", icon: "attendance" },
        { label: "My Profile", to: "/profile", icon: "profile" },
        { label: "My Onboarding", to: "/my-onboarding", icon: "employees" },
      ],
    },
  ];

  function isHrSectionExpanded(sectionId: HrNavigationSection["id"]): boolean {
    return sectionId === "hr-management"
      ? hrManagementExpanded
      : mySpaceExpanded;
  }

  function toggleHrSection(sectionId: HrNavigationSection["id"]): void {
    if (sectionId === "hr-management") {
      setHrManagementExpanded((expanded) => !expanded);
    } else {
      setMySpaceExpanded((expanded) => !expanded);
    }
  }

  function handleLogout(): void {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="dashboard-layout">
      {mobileNavigationOpen && (
        <button
          aria-label="Close navigation"
          className="dashboard-sidebar-backdrop"
          onClick={() => setMobileNavigationOpen(false)}
          type="button"
        />
      )}

      <aside
        aria-label="Main sidebar"
        className={`dashboard-sidebar${mobileNavigationOpen ? " is-open" : ""}`}
      >
        <Link
          aria-label="Termgrid dashboard"
          className="dashboard-brand"
          onClick={() => setMobileNavigationOpen(false)}
          to="/dashboard"
        >
          <span aria-hidden="true" className="dashboard-brand-mark">
            T
          </span>
          <span className="dashboard-brand-copy">
            <strong>termgrid</strong>
            <small>Employee workspace</small>
          </span>
        </Link>

        {user?.role === "HR" ? (
          <div className="dashboard-nav-sections">
            {hrNavigationSections.map((section) => {
              const expanded = isHrSectionExpanded(section.id);
              const navigationId = `dashboard-nav-${section.id}`;
              return (
                <section className="dashboard-nav-section" key={section.id}>
                  <button
                    aria-controls={navigationId}
                    aria-expanded={expanded}
                    aria-label={`${expanded ? "Collapse" : "Expand"} ${section.label}`}
                    className="dashboard-nav-section-toggle"
                    onClick={() => toggleHrSection(section.id)}
                    type="button"
                  >
                    <span>{section.label}</span>
                    <svg
                      aria-hidden="true"
                      className={`dashboard-nav-section-chevron${expanded ? " is-expanded" : ""}`}
                      fill="none"
                      viewBox="0 0 16 16"
                    >
                      <path
                        d="m4 6 4 4 4-4"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.5"
                      />
                    </svg>
                  </button>
                  <NavigationLinks
                    hidden={!expanded}
                    items={section.items}
                    label={`${section.label} navigation`}
                    onNavigate={() => setMobileNavigationOpen(false)}
                  />
                </section>
              );
            })}
          </div>
        ) : (
          <>
            <div className="dashboard-nav-label">WORKSPACE</div>
            <NavigationLinks
              items={navigationItems}
              label="Workspace navigation"
              onNavigate={() => setMobileNavigationOpen(false)}
            />
          </>
        )}

        <div className="dashboard-sidebar-footer">
          <span className="dashboard-status-indicator" aria-hidden="true" />
          <span>Secure employee workspace</span>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-header">
          <div className="dashboard-header-start">
            <button
              aria-expanded={mobileNavigationOpen}
              aria-label={mobileNavigationOpen ? "Close navigation" : "Open navigation"}
              className="dashboard-mobile-menu"
              onClick={() => setMobileNavigationOpen((open) => !open)}
              type="button"
            >
              <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                <path
                  d="M4 6h16M4 12h16M4 18h16"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="1.8"
                />
              </svg>
            </button>
            <div className="dashboard-heading">
              <span>TERMGRID WORKSPACE</span>
              <h1>{getPageTitle(location.pathname, user?.role)}</h1>
            </div>
          </div>

          <div className="dashboard-profile">
            <button
              aria-expanded={profileMenuOpen}
              aria-haspopup="true"
              className="dashboard-profile-trigger"
              onClick={() => setProfileMenuOpen((open) => !open)}
              type="button"
            >
              <span aria-hidden="true" className="dashboard-avatar">
                {getDisplayInitials(displayName)}
              </span>
              <span className="dashboard-profile-trigger-copy">
                <strong>{displayName}</strong>
                <small>{roleLabel}</small>
              </span>
              <svg
                aria-hidden="true"
                className={`dashboard-chevron${profileMenuOpen ? " is-open" : ""}`}
                fill="none"
                viewBox="0 0 20 20"
              >
                <path
                  d="m5 7.5 5 5 5-5"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.7"
                />
              </svg>
            </button>

            {profileMenuOpen && (
              <div className="dashboard-profile-menu">
                <div className="dashboard-profile-details">
                  <strong>{displayName}</strong>
                  <span>{user?.email}</span>
                  <span>{roleLabel}</span>
                  {profileNameError && (
                    <small role="status">
                      Employee name could not be loaded; showing account email.
                    </small>
                  )}
                </div>
                <button className="dashboard-logout" onClick={handleLogout} type="button">
                  <svg aria-hidden="true" fill="none" viewBox="0 0 20 20">
                    <path
                      d="M8 3H4.5A1.5 1.5 0 0 0 3 4.5v11A1.5 1.5 0 0 0 4.5 17H8m4-3 4-4-4-4m4 4H7"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.6"
                    />
                  </svg>
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="dashboard-content">
          <Outlet context={{ displayName } satisfies DashboardOutletContext} />
        </main>
      </div>
    </div>
  );
}
