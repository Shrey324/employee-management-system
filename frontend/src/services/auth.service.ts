import api from "../api/axios";

export interface LoginRequest {
  email: string;
  password: string;
}

export type UserRole = "ADMIN" | "HR" | "EMPLOYEE";

export interface LoginUser {
  id: string;
  email: string;
  role: UserRole;
  mustChangePassword: boolean;
  employeeId?: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: LoginUser;
}

export async function login(credentials: LoginRequest): Promise<LoginResponse> {
  const response = await api.post<LoginResponse>("/auth/login", credentials);
  return response.data;
}
