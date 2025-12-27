import axiosInstance from '@/lib/axios';

export interface User {
  _id: string;
  firstName: string;
  lastName: string;
  email?: string;
  user_phone: string;
  user_name: string;
  avatar?: string;
  role: 'customer' | 'provider' | 'admin';
  isActive: boolean;
  providerProfile?: {
    isApproved: boolean;
    bio?: string;
    servicesOffered: any[];
  };
}

export interface AuthResponse {
  status: number;
  data: {
    user: User;
    accessToken: string;
  };
  message: string;
}

export interface OTPResponse {
  status: number;
  data: {
    otpId: string;
    expiresAt: string;
  };
  message: string;
}

// Send OTP to phone
export const sendOTP = async (phone: string) => {
  const response = await axiosInstance.post<OTPResponse>('/auth/send-otp', { phone });
  return response.data;
};

// Verify OTP
export const verifyOTP = async (phone: string, otp: string, otpId: string) => {
  const response = await axiosInstance.post('/auth/verify-otp', { phone, otp, otpId });
  return response.data;
};

// Register with phone (after OTP verification)
export const registerWithPhone = async (data: {
  phone: string;
  firstName: string;
  lastName: string;
  role: 'customer' | 'provider';
  otpId: string;
}) => {
  const response = await axiosInstance.post<AuthResponse>('/auth/register/phone', data);
  return response.data;
};

// Login with phone (sends OTP)
export const loginWithPhone = async (phone: string) => {
  const response = await axiosInstance.post<OTPResponse>('/auth/login/phone', { phone });
  return response.data;
};

// Verify OTP and login
export const verifyOTPAndLogin = async (phone: string, otp: string, otpId: string) => {
  const response = await axiosInstance.post<AuthResponse>('/auth/login/phone/verify', {
    phone,
    otp,
    otpId,
  });
  return response.data;
};

// Login with email and password
export const loginWithEmail = async (email: string, password: string) => {
  const response = await axiosInstance.post<AuthResponse>('/auth/login/email', {
    email,
    password,
  });
  return response.data;
};

// Register with email (optional, for users who want password-based login)
export const registerWithEmail = async (data: {
  phone: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: 'customer' | 'provider';
  otpId: string;
}) => {
  const response = await axiosInstance.post<AuthResponse>('/auth/register/phone', data);
  return response.data;
};

// Logout
export const logout = async () => {
  const response = await axiosInstance.post('/auth/logout');
  return response.data;
};

// Refresh access token
export const refreshToken = async () => {
  const response = await axiosInstance.post<AuthResponse>('/auth/refresh-token');
  return response.data;
};

// Get current user
export const getCurrentUser = async () => {
  const response = await axiosInstance.get<{ status: number; data: User; message: string }>(
    '/users/me'
  );
  return response.data;
};
