import { Injectable } from '@angular/core';

export interface TokenPayload {
  userId: string;
  username: string;
  email: string;
  permissions: string[]; // Ej: ['groups_view', 'tickets_edit']
  iat: number;           // Issued at (timestamp)
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly TOKEN_KEY = 'auth_token';

  /**
   * Genera un "token" local en Base64 con los permisos del usuario.
   * Simula lo que devolvería un backend real con un JWT.
   */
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

  // Mantenidos por compatibilidad con los componentes que los llaman
  login(): void {}
  logout(): void {}

  get isAuthenticated(): boolean {
    return this.getDecodedToken() !== null;
  }
}
