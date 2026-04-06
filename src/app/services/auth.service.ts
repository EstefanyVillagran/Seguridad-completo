import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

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
  permissions: string[];
}

export interface ApiLoginResponse {
  statusCode: number;
  intOpCode: number;
  data: ApiUser | ApiUser[];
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

const API_URL = 'https://spatial-delcine-devemma-edfc3f92.koyeb.app';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly TOKEN_KEY = 'auth_token';

  constructor(private http: HttpClient) {}

  /**
   * Llama al endpoint POST /login de la API real.
   * El response incluye statusCode, intOpCode y data con los permisos.
   */
  apiLogin(email: string, password: string): Observable<ApiLoginResponse> {
    return this.http.post<ApiLoginResponse>(`${API_URL}/login`, { email, password });
  }

  /**
   * Consulta el endpoint GET /permissions como respaldo cuando /login no trae permisos.
   */
  apiGetPermissions(): Observable<PermissionsApiResponse> {
    return this.http.get<PermissionsApiResponse>(`${API_URL}/permissions`);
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

  // Compatibilidad con componentes existentes
  login(): void {}

  logout(): void {
    this.removeToken();
  }

  get isAuthenticated(): boolean {
    return this.getDecodedToken() !== null;
  }
}
