import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface TokenPayload {
  userId: string;
  username: string;
  email: string;
  permissions: string[]; // Ej: ['group:view', 'ticket:edit', 'user:manage']
  iat: number;           // Issued at (timestamp)
}

export interface ApiUser {
  id?: string;
  userId?: string;
  email?: string;
  username?: string;
  name?: string;
  token?: string;
  tokenType?: string;
  permissions: string[];
}

export interface ApiLoginResponse {
  statusCode: number;
  intOpCode: string;
  data: ApiUser | ApiUser[];
}

export interface ApiRegisterResponse {
  statusCode: number;
  intOpCode: string;
  data: ApiUser | ApiUser[];
}

export interface ApiBasicResponse {
  statusCode: number;
  intOpCode: string;
  data: Array<{ message?: string }>;
}

interface ApiPermissionsByUser {
  email?: string;
  password?: string;
  permissions?: string[];
}

type PermissionsApiResponse =
  | string[]
  | ApiPermissionsByUser[]
  | { permissions?: string[]; data?: string[] | { permissions?: string[] } };

const API_URL = environment.apiGatewayUrl;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly TOKEN_KEY = 'auth_token';
  private readonly COOKIE_NAME = 'gateway_auth_token';

  constructor(private http: HttpClient) {}

  /**
   * Llama al endpoint POST /users-ms/auth/login via API Gateway.
   * El response incluye statusCode, intOpCode y data con los permisos.
   */
  apiLogin(identifier: string, password: string): Observable<ApiLoginResponse> {
    return this.http.post<ApiLoginResponse>(`${API_URL}/users-ms/auth/login`, {
      identifier,
      password,
    });
  }

  /**
   * Llama al endpoint POST /users-ms/auth/register via API Gateway.
   */
  apiRegister(email: string, username: string, password: string): Observable<ApiRegisterResponse> {
    return this.http.post<ApiRegisterResponse>(`${API_URL}/users-ms/auth/register`, {
      email,
      username,
      password,
    });
  }

  apiChangePassword(currentPassword: string, newPassword: string): Observable<ApiBasicResponse> {
    return this.http.post<ApiBasicResponse>(`${API_URL}/users-ms/auth/change-password`, {
      currentPassword,
      newPassword,
    });
  }

  /**
   * Consulta el endpoint GET /users-ms/permissions como respaldo cuando /login no trae permisos.
   */
  apiGetPermissions(): Observable<PermissionsApiResponse> {
    return this.http.get<PermissionsApiResponse>(`${API_URL}/users-ms/permissions`);
  }

  extractPermissions(response: PermissionsApiResponse | null | undefined): string[] {
    if (!response) {
      return [];
    }

    if (Array.isArray(response)) {
      if (response.length > 0 && typeof response[0] === 'string') {
        return (response as string[]).filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      }
      return [];
    }

    if (Array.isArray(response.data)) {
      return response.data.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    }

    if (Array.isArray(response.permissions)) {
      return response.permissions.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    }

    if (response.data && typeof response.data === 'object' && Array.isArray(response.data.permissions)) {
      return response.data.permissions.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    }

    return [];
  }

  extractPermissionsForEmail(response: PermissionsApiResponse | null | undefined, email: string): string[] {
    if (!response || !Array.isArray(response)) {
      return this.extractPermissions(response);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const fromList = (response as ApiPermissionsByUser[]).find((item) => {
      return typeof item?.email === 'string' && item.email.trim().toLowerCase() === normalizedEmail;
    });

    const permissions = fromList?.permissions ?? [];
    return permissions.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }

  /** Genera un "token" local en Base64 con los permisos del usuario. */
  generateToken(payload: Omit<TokenPayload, 'iat'>): void {
    const token: TokenPayload = { ...payload, iat: Date.now() };
    localStorage.setItem(this.TOKEN_KEY, btoa(JSON.stringify(token)));
  }

  /** Decodifica y retorna el payload del token activo, o null si no existe. */
  getDecodedToken(): TokenPayload | null {
    const raw = localStorage.getItem(this.TOKEN_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(atob(raw)) as TokenPayload;
    } catch {
      this.removeToken();
      return null;
    }
  }

  removeToken(): void {
    localStorage.removeItem(this.TOKEN_KEY);
  }

  setGatewayToken(token: string): void {
    document.cookie = `${this.COOKIE_NAME}=${encodeURIComponent(token)}; path=/; SameSite=Lax`;
  }

  getGatewayToken(): string | null {
    const prefix = `${this.COOKIE_NAME}=`;
    const fromCookie = document.cookie
      .split(';')
      .map((item) => item.trim())
      .find((item) => item.startsWith(prefix));

    if (!fromCookie) {
      return null;
    }

    return decodeURIComponent(fromCookie.slice(prefix.length));
  }

  clearGatewayToken(): void {
    document.cookie = `${this.COOKIE_NAME}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
  }

  // Compatibilidad con componentes existentes
  login(): void {}

  logout(): void {
    this.removeToken();
    this.clearGatewayToken();
  }

  get isAuthenticated(): boolean {
    return this.getDecodedToken() !== null;
  }
}
