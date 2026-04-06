import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { hash } from 'bcryptjs';
import { SupabaseService } from './supabase.service';
import {
  loginRequestSchema,
  loginResponseSchema,
  permissionsResponseSchema,
  registerUserSchema,
} from '../schemas/api-json-schemas';

const API_URL = 'https://spatial-delcine-devemma-edfc3f92.koyeb.app';

type AppRole = 'admin' | 'pm' | 'dev' | 'support';

interface RegisterUserInput {
  nombreCompleto: string;
  usuario: string;
  email: string;
  password: string;
  rol: AppRole;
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
  private readonly permissionsByRole: Record<AppRole, string[]> = {
    admin: [
      'user:view', 'user:add', 'user:edit', 'user:edit:profile', 'user:delete', 'user:manage',
      'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
      'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage',
    ],
    pm: [
      'user:view', 'user:edit:profile',
      'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
      'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage',
    ],
    dev: [
      'user:view', 'user:edit:profile',
      'group:view',
      'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:edit:state', 'ticket:edit:comment',
    ],
    support: [
      'user:view', 'user:edit:profile',
      'group:view',
      'ticket:view', 'ticket:add', 'ticket:edit:comment',
    ],
  };

  constructor(
    private http: HttpClient,
    private supabase: SupabaseService,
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
  login(email: string, password: string): Observable<unknown> {
    return this.http.post(`${API_URL}/login`, { email, password });
  }

  // API muestra: GET /permissions
  getPermissions(): Observable<unknown> {
    return this.http.get(`${API_URL}/permissions`);
  }

  // Servicio de USERS conectado a BD (Supabase)
  async getUsers() {
    return this.supabase.getUsuarios();
  }

  async getUserById(id: number) {
    return this.supabase.getUsuarioById(id);
  }

  async addUser(input: RegisterUserInput) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const normalizedUsername = input.usuario.trim();

    const [existingByEmail, existingByUsername] = await Promise.all([
      this.supabase.getUsuarioByEmail(normalizedEmail),
      this.supabase.getUsuarioByUsername(normalizedUsername),
    ]);

    if (existingByEmail) {
      throw new DuplicateUserError('email');
    }

    if (existingByUsername) {
      throw new DuplicateUserError('username');
    }

    const _permisosRol = this.permissionsByRole[input.rol] ?? [];
    const passwordHash = await hash(input.password, 10);

    // Nota: permisos_globales en tu schema actual es UUID[], por eso se deja null.
    // El set de permisos por rol queda definido en permissionsByRole para uso de la app/API.
    return this.supabase.createUsuario({
      nombre_completo: input.nombreCompleto,
      direccion: input.direccion ?? null,
      telefono: input.telefono ?? null,
      fecha_inicio: input.fechaInicio ?? new Date().toISOString().split('T')[0],
      username: normalizedUsername,
      email: normalizedEmail,
      password: passwordHash,
      last_login: null,
      permisos_globales: null,
    });
  }

  async updateUser(id: number, patch: Partial<RegisterUserInput>) {
    const normalizedEmail = patch.email?.trim().toLowerCase();
    const normalizedUsername = patch.usuario?.trim();

    if (normalizedEmail) {
      const existingByEmail = await this.supabase.getUsuarioByEmail(normalizedEmail);
      if (existingByEmail && existingByEmail.id !== id) {
        throw new DuplicateUserError('email');
      }
    }

    if (normalizedUsername) {
      const existingByUsername = await this.supabase.getUsuarioByUsername(normalizedUsername);
      if (existingByUsername && existingByUsername.id !== id) {
        throw new DuplicateUserError('username');
      }
    }

    return this.supabase.updateUsuario(id, {
      nombre_completo: patch.nombreCompleto,
      direccion: patch.direccion,
      telefono: patch.telefono,
      username: normalizedUsername,
      email: normalizedEmail,
    });
  }

  async deleteUser(id: number) {
    return this.supabase.deleteUsuario(id);
  }
}
