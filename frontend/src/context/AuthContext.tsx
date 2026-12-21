import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import api from "../api/axios";
import {
  login as loginWithCredentials,
  type LoginUser,
  type UserRole,
} from "../services/auth.service";

const sessionStorageKey = "ems.auth.session";

interface StoredSession {
  accessToken: string;
  user: LoginUser;
}

export interface AuthContextValue {
  accessToken: string | null;
  user: LoginUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginUser>;
  completePasswordChange: () => void;
  logout: () => void;
}

interface AuthProviderProps {
  children: ReactNode;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function setAuthorizationHeader(accessToken: string): void {
  api.defaults.headers.common.Authorization = `Bearer ${accessToken}`;
}

function clearAuthorizationHeader(): void {
  delete api.defaults.headers.common.Authorization;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUserRole(value: unknown): value is UserRole {
  return value === "ADMIN" || value === "HR" || value === "EMPLOYEE";
}

function readSafeUser(value: unknown): LoginUser | null {
  if (!isRecord(value)) {
    return null;
  }

  const { id, email, role, employeeId, mustChangePassword } = value;
  if (
    typeof id !== "string" ||
    id.length === 0 ||
    typeof email !== "string" ||
    email.length === 0 ||
    !isUserRole(role) ||
    (employeeId !== undefined && typeof employeeId !== "string") ||
    (mustChangePassword !== undefined && typeof mustChangePassword !== "boolean")
  ) {
    return null;
  }

  return {
    id,
    email,
    role,
    mustChangePassword: mustChangePassword === true,
    ...(typeof employeeId === "string" ? { employeeId } : {}),
  };
}

function restoreStoredSession(): StoredSession | null {
  const storedValue = sessionStorage.getItem(sessionStorageKey);
  if (storedValue === null) {
    return null;
  }

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(storedValue);
  } catch {
    sessionStorage.removeItem(sessionStorageKey);
    return null;
  }

  if (
    !isRecord(parsedValue) ||
    typeof parsedValue.accessToken !== "string" ||
    parsedValue.accessToken.trim().length === 0
  ) {
    sessionStorage.removeItem(sessionStorageKey);
    return null;
  }

  const user = readSafeUser(parsedValue.user);
  if (!user) {
    sessionStorage.removeItem(sessionStorageKey);
    return null;
  }

  return { accessToken: parsedValue.accessToken, user };
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<LoginUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const storedSession = restoreStoredSession();
    if (storedSession) {
      setAuthorizationHeader(storedSession.accessToken);
      setAccessToken(storedSession.accessToken);
      setUser(storedSession.user);
    } else {
      clearAuthorizationHeader();
    }
    setIsLoading(false);
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<LoginUser> => {
    const response = await loginWithCredentials({ email, password });
    if (
      typeof response.accessToken !== "string" ||
      response.accessToken.trim().length === 0
    ) {
      throw new Error("Login response did not contain a valid access token");
    }

    const safeUser: LoginUser = {
      id: response.user.id,
      email: response.user.email,
      role: response.user.role,
      mustChangePassword: response.user.mustChangePassword,
      ...(response.user.employeeId
        ? { employeeId: response.user.employeeId }
        : {}),
    };
    const session: StoredSession = {
      accessToken: response.accessToken,
      user: safeUser,
    };

    sessionStorage.setItem(sessionStorageKey, JSON.stringify(session));
    setAuthorizationHeader(session.accessToken);
    setAccessToken(session.accessToken);
    setUser(session.user);
    return safeUser;
  }, []);

  const completePasswordChange = useCallback((): void => {
    if (!accessToken || !user) return;

    const updatedUser: LoginUser = {
      ...user,
      mustChangePassword: false,
    };
    const session: StoredSession = { accessToken, user: updatedUser };
    sessionStorage.setItem(sessionStorageKey, JSON.stringify(session));
    setUser(updatedUser);
  }, [accessToken, user]);

  const logout = useCallback((): void => {
    clearAuthorizationHeader();
    setAccessToken(null);
    setUser(null);
    sessionStorage.removeItem(sessionStorageKey);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      accessToken,
      user,
      isAuthenticated: accessToken !== null && user !== null,
      isLoading,
      login,
      completePasswordChange,
      logout,
    }),
    [accessToken, user, isLoading, login, completePasswordChange, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
