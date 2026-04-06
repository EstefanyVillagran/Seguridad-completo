import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class SupabaseService {
  private supabase: SupabaseClient;

  private readonly permissionAliases: Record<string, string> = {
    'group:create': 'group:add',
    'ticket:create': 'ticket:add',
    'user:profile': 'user:edit:profile',
  };

  constructor() {
    this.supabase = createClient(
      environment.supabaseUrl,
      environment.supabasePublishableKey
    );
  }

  getClient(): SupabaseClient {
    return this.supabase;
  }

  // USUARIOS
  async getUsuarios() {
    const { data, error } = await this.supabase
      .from('usuarios')
      .select('*');
    if (error) console.error('Error:', error);
    return data;
  }

  async getUsuarioById(id: number) {
    const { data, error } = await this.supabase
      .from('usuarios')
      .select('*')
      .eq('id', id)
      .single();
    if (error) console.error('Error:', error);
    return data;
  }

  async getUsuarioByEmail(email: string) {
    const { data, error } = await this.supabase
      .from('usuarios')
      .select('*')
      .eq('email', email.trim().toLowerCase())
      .maybeSingle();
    if (error) console.error('Error:', error);
    return data;
  }

  async getUsuarioByUsername(username: string) {
    const { data, error } = await this.supabase
      .from('usuarios')
      .select('*')
      .eq('username', username.trim())
      .maybeSingle();
    if (error) console.error('Error:', error);
    return data;
  }

  async createUsuario(usuario: any) {
    const { data, error } = await this.supabase
      .from('usuarios')
      .insert([usuario])
      .select();
    if (error) console.error('Error:', error);
    return data;
  }

  async updateUsuario(id: number, usuario: any) {
    const { data, error } = await this.supabase
      .from('usuarios')
      .update(usuario)
      .eq('id', id)
      .select();
    if (error) console.error('Error:', error);
    return data;
  }

  async deleteUsuario(id: number) {
    const { error } = await this.supabase
      .from('usuarios')
      .delete()
      .eq('id', id);
    if (error) console.error('Error:', error);
  }

  // GRUPOS
  async getGrupos() {
    const { data, error } = await this.supabase
      .from('grupos')
      .select('*');
    if (error) console.error('Error:', error);
    return data;
  }

  async getGrupoById(id: number) {
    const { data, error } = await this.supabase
      .from('grupos')
      .select('*')
      .eq('id', id)
      .single();
    if (error) console.error('Error:', error);
    return data;
  }

  async createGrupo(grupo: any) {
    const { data, error } = await this.supabase
      .from('grupos')
      .insert([grupo])
      .select();
    if (error) console.error('Error:', error);
    return data;
  }

  async updateGrupo(id: number, grupo: any) {
    const { data, error } = await this.supabase
      .from('grupos')
      .update(grupo)
      .eq('id', id)
      .select();
    if (error) console.error('Error:', error);
    return data;
  }

  async deleteGrupo(id: number) {
    const { error } = await this.supabase
      .from('grupos')
      .delete()
      .eq('id', id);
    if (error) console.error('Error:', error);
  }

  // TICKETS
  async getTickets() {
    const { data, error } = await this.supabase
      .from('tickets')
      .select('*');
    if (error) console.error('Error:', error);
    return data;
  }

  async getTicketById(id: number) {
    const { data, error } = await this.supabase
      .from('tickets')
      .select('*')
      .eq('id', id)
      .single();
    if (error) console.error('Error:', error);
    return data;
  }

  async createTicket(ticket: any) {
    const { data, error } = await this.supabase
      .from('tickets')
      .insert([ticket])
      .select();
    if (error) console.error('Error:', error);
    return data;
  }

  async updateTicket(id: number, ticket: any) {
    const { data, error } = await this.supabase
      .from('tickets')
      .update(ticket)
      .eq('id', id)
      .select();
    if (error) console.error('Error:', error);
    return data;
  }

  async deleteTicket(id: number) {
    const { error } = await this.supabase
      .from('tickets')
      .delete()
      .eq('id', id);
    if (error) console.error('Error:', error);
  }

  // PERMISOS
  async getPermisos() {
    const { data, error } = await this.supabase
      .from('permisos')
      .select('*');
    if (error) console.error('Error:', error);
    return data;
  }

  async getPermisoByNombre(nombre: string) {
    const { data, error } = await this.supabase
      .from('permisos')
      .select('*')
      .eq('nombre', nombre.trim())
      .maybeSingle();
    if (error) console.error('Error:', error);
    return data;
  }

  async createPermiso(permiso: { nombre: string; descripcion?: string | null }) {
    const { data, error } = await this.supabase
      .from('permisos')
      .insert([permiso])
      .select();
    if (error) console.error('Error:', error);
    return data;
  }

  async ensurePermiso(nombre: string, descripcion?: string) {
    const existing = await this.getPermisoByNombre(nombre);
    if (existing?.id) {
      return existing;
    }

    const created = await this.createPermiso({
      nombre,
      descripcion: descripcion ?? null,
    });

    return created?.[0] ?? null;
  }

  async getGrupoUsuarioPermisosByUsuario(usuarioId: number) {
    const { data, error } = await this.supabase
      .from('grupo_usuario_permisos')
      .select('*')
      .eq('usuario_id', usuarioId);
    if (error) console.error('Error:', error);
    return data;
  }

  async getGrupoUsuarioPermisos() {
    const { data, error } = await this.supabase
      .from('grupo_usuario_permisos')
      .select('*');
    if (error) console.error('Error:', error);
    return data;
  }

  async deleteGrupoUsuarioPermisosByUsuario(usuarioId: number) {
    const { error } = await this.supabase
      .from('grupo_usuario_permisos')
      .delete()
      .eq('usuario_id', usuarioId);
    if (error) console.error('Error:', error);
  }

  async addGrupoUsuarioPermisos(
    rows: Array<{ grupo_id: number; usuario_id: number; permiso_id: number }>
  ) {
    if (!rows.length) {
      return [];
    }

    const { data, error } = await this.supabase
      .from('grupo_usuario_permisos')
      .insert(rows)
      .select();
    if (error) console.error('Error:', error);
    return data;
  }

  async getPermissionNamesByUsuario(usuarioId: number): Promise<string[]> {
    const rows = await this.getGrupoUsuarioPermisosByUsuario(usuarioId);
    if (!rows?.length) {
      return [];
    }

    const permisoIds = [...new Set(rows.map((row: any) => row.permiso_id).filter((id: unknown): id is number => typeof id === 'number'))];
    if (!permisoIds.length) {
      return [];
    }

    const { data, error } = await this.supabase
      .from('permisos')
      .select('id,nombre')
      .in('id', permisoIds);
    if (error) {
      console.error('Error:', error);
      return [];
    }

    const mapById = new Map<number, string>((data ?? []).map((permiso: any) => [permiso.id, permiso.nombre]));
    const names = new Set<string>();

    for (const row of rows) {
      const baseName = mapById.get(row.permiso_id);
      if (!baseName) {
        continue;
      }

      const normalizedBase = this.permissionAliases[baseName] ?? baseName;

      names.add(normalizedBase);

      if (normalizedBase === 'group:edit') {
        names.add(`group:edit:${row.grupo_id}`);
      }
    }

    return [...names];
  }

  // ESTADOS
  async getEstados() {
    const { data, error } = await this.supabase
      .from('estados')
      .select('*');
    if (error) console.error('Error:', error);
    return data;
  }

  // PRIORIDADES
  async getPrioridades() {
    const { data, error } = await this.supabase
      .from('prioridades')
      .select('*');
    if (error) console.error('Error:', error);
    return data;
  }

  // COMENTARIOS
  async getComentariosByTicket(ticketId: number) {
    const { data, error } = await this.supabase
      .from('comentarios')
      .select('*')
      .eq('ticket_id', ticketId);
    if (error) console.error('Error:', error);
    return data;
  }

  async createComentario(comentario: any) {
    const { data, error } = await this.supabase
      .from('comentarios')
      .insert([comentario])
      .select();
    if (error) console.error('Error:', error);
    return data;
  }

  // GRUPO MIEMBROS
  async getGrupoMiembros() {
    const { data, error } = await this.supabase
      .from('grupo_miembros')
      .select('*');
    if (error) console.error('Error:', error);
    return data;
  }

  async addMiembroToGrupo(grupoId: number, usuarioId: number) {
    const { data, error } = await this.supabase
      .from('grupo_miembros')
      .insert([{ grupo_id: grupoId, usuario_id: usuarioId }]);
    if (error) console.error('Error:', error);
    return data;
  }

  async removeMiembroFromGrupo(grupoId: number, usuarioId: number) {
    const { error } = await this.supabase
      .from('grupo_miembros')
      .delete()
      .eq('grupo_id', grupoId)
      .eq('usuario_id', usuarioId);
    if (error) console.error('Error:', error);
  }

  async getMiembrosByGrupo(grupoId: number) {
    const { data, error } = await this.supabase
      .from('grupo_miembros')
      .select('usuario_id')
      .eq('grupo_id', grupoId);
    if (error) console.error('Error:', error);
    return data;
  }
}
