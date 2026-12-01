import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { ApiError } from '@/types';

// Read API URL from environment variable, fallback to standard FastAPI URL
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Request interceptor to attach JWT token if present
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('kuber_access_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle errors cleanly
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiError>) => {
    if (error.response?.status === 401) {
      // Clear token on 401 Unauthorized
      localStorage.removeItem('kuber_access_token');
    }
    
    // Normalize error object
    const normalizedError: ApiError = {
      detail:
        error.response?.data?.detail ||
        (error.code === 'ERR_NETWORK'
          ? 'Backend API server unreachable. Please start the FastAPI backend server.'
          : error.message || 'An unexpected error occurred.'),
      status_code: error.response?.status,
      errors: error.response?.data?.errors,
    };

    return Promise.reject(normalizedError);
  }
);

