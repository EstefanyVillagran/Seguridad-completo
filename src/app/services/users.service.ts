import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  loginRequestSchema,
  loginResponseSchema,
  permissionsResponseSchema,
  registerUserSchema,
} from '../schemas/api-json-schemas';

const API_URL = environment.apiGatewayUrl;

interface RegisterUserInput {
  nombreCompleto: string;
  usuario: string;
  email: string;
  password: string;
  rol?: string;
  direccion?: string;
  telefono?: string;
  fechaInicio?: string;
}

export class DuplicateUserError extends Error {
  constructor(public readonly field: 'email' | 'username') {
    super(field === 'email' ? 'El correo ya está registrado.' : 'El nombre de usuario ya está registrado.');
    this.name = 'DuplicateUserError';
  }
}

@Injectable({
  providedIn: 'root',
})
export class UsersService {
  private usersCache: any[] | null = null;
  private usersCacheAt = 0;
  private readonly usersCacheTtlMs = 30000;

  constructor(
    private http: HttpClient,
  ) {}

  // JSON Schema para validación de inputs/outputs de la API (login, permisos, registro)    
  getApiSchemas() {
    return {
      loginRequestSchema,
      loginResponseSchema,
      permissionsResponseSchema,
      registerUserSchema,
    };
  }

  // API muestra: POST /login
  login(identifier: string, password: string): Observable<unknown> {
    return this.http.post(`${API_URL}/users-ms/auth/login`, { identifier, password });
  }

  // API muestra: GET /permissions
  getPermissions(): Observable<unknown> {
    return this.http.get(`${API_URL}/users-ms/permissions`);
  }

  // Servicio de USERS conectado via API Gateway
  async getUsers(forceRefresh = false): Promise<any[]> {
    const cacheIsFresh = this.usersCache && (Date.now() - this.usersCacheAt) < this.usersCacheTtlMs;
    if (!forceRefresh && cacheIsFresh) {
      return this.usersCache ?? [];
    }

    const response = await firstValueFrom(this.http.get<any>(`${API_URL}/users-ms/users`));
    this.usersCache = Array.isArray(response?.data) ? response.data : [];
    this.usersCacheAt = Date.now();
    return this.usersCache ?? [];
  }

  async getUserById(id: number): Promise<any | null> {
    const users = await this.getUsers();
    return users.find((user: any) => Number(user.id) === Number(id)) || null;
  }

  async getUserByEmail(email: string): Promise<any | null> {
    const normalized = String(email || '').trim().toLowerCase();
    const users = await this.getUsers();
    return users.find((user: any) => String(user.email || '').trim().toLowerCase() === normalized) || null;
  }

  async addUser(input: RegisterUserInput) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const normalizedUsername = input.usuario.trim();
    try {
      const response = await firstValueFrom(this.http.post<any>(`${API_URL}/users-ms/auth/register`, {
        email: normalizedEmail,
        username: normalizedUsername,
        password: input.password,
      }));
      this.usersCache = null;
      return response?.data ?? [];
    } catch (error: any) {
      const message = String(error?.error?.data?.[0]?.message || '').toLowerCase();
      if (message.includes('email')) throw new DuplicateUserError('email');
      if (message.includes('usuario') || message.includes('username')) throw new DuplicateUserError('username');
      throw error;
    }
  }

  async updateUser(id: number, patch: Partial<RegisterUserInput>) {
    const normalizedEmail = patch.email?.trim().toLowerCase();
    const normalizedUsername = patch.usuario?.trim();
    const response = await firstValueFrom(this.http.put<any>(`${API_URL}/users-ms/users/${id}`, {
      nombreCompleto: patch.nombreCompleto,
      username: normalizedUsername,
      email: normalizedEmail,
      telefono: patch.telefono,
      direccion: patch.direccion,
      fechaInicio: patch.fechaInicio,
    }));
    this.usersCache = null;
    return response?.data ?? [];
  }

  async deleteUser(id: number) {
    const response = await firstValueFrom(this.http.delete<any>(`${API_URL}/users-ms/users/${id}`));
    this.usersCache = null;
    return response?.data ?? [];
  }

  async getUserGroupPermissions(userId: number): Promise<Array<{ groupId: number; groupName: string; permissions: string[] }>> {
    const response = await firstValueFrom(this.http.get<any>(`${API_URL}/users-ms/users/${userId}/group-permissions`));
    return Array.isArray(response?.data) ? response.data : [];
  }

  async saveUserGroupPermissions(userId: number, assignments: Array<{ groupId: number; permissions: string[] }>): Promise<void> {
    await firstValueFrom(this.http.put<any>(`${API_URL}/users-ms/users/${userId}/group-permissions`, {
      assignments,
    }));
  }
}
