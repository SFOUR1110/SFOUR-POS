// Shared types used by both server and desktop apps

export type Role = 'OWNER' | 'CASHIER';

export type BillStatus = 'ACTIVE' | 'CANCELLED';

export type PaymentMethod = 'CASH' | 'UPI' | 'CREDIT';

export interface UserPayload {
  id: number;
  username: string;
  name: string;
  role: Role;
  counterId: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface LoginRequest {
  username: string;
  pin?: string;       // cashier: 4–6 digit PIN
  password?: string;  // owner: full password
  counterId: number;
}

export interface LoginResponse {
  token: string;
  refreshToken: string;
  user: UserPayload;
  expiresIn: number;
}
