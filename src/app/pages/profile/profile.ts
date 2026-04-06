import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageService } from 'primeng/api';
import { ToastModule } from 'primeng/toast';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import {
  GroupPermissionSummary,
  PermissionsService,
} from '../../services/permissions-state.service';
import { SupabaseService } from '../../services/supabase.service';
import { TicketDataService } from '../../services/ticket-data.service';

interface UserProfile {
  nombreCompleto: string;
  usuario: string;
  email: string;
  telefono: string;
  fechaNacimiento: string;
  direccion: string;
}

interface AssignedTicket {
  id: number;
  titulo: string;
  estado: 'Pendiente' | 'En progreso' | 'Revision' | 'Hecho';
  prioridad: 'Alta' | 'Media' | 'Baja';
  fechaLimite: string;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    CardModule,
    ButtonModule,
    InputTextModule,
    ToastModule,
    TableModule,
    TagModule,
  ],
  templateUrl: './profile.html',
  styleUrls: ['./profile.css'],
  providers: [MessageService]
})
export class Profile implements OnInit {
  profileData: UserProfile = {
    nombreCompleto: 'Juan Pérez',
    usuario: 'juanperez',
    email: 'juan@example.com',
    telefono: '1234567890',
    fechaNacimiento: '1990-05-15',
    direccion: 'Calle Principal 123, Apto 4B'
  };

  isEditMode = false;
  editData: UserProfile = { ...this.profileData };
  assignedTickets: AssignedTicket[] = [];
  directPermissions: string[] = [];
  effectivePermissions: string[] = [];
  groupPermissions: GroupPermissionSummary[] = [];
  private currentUserDbId: number | null = null;

  pendingCount = 0;
  inProgressCount = 0;
  doneCount = 0;

  constructor(
    private messageService: MessageService,
    private permissionsService: PermissionsService,
    private supabaseService: SupabaseService,
    private ticketDataService: TicketDataService,
  ) {}

  ngOnInit() {
    this.loadUserProfile();
    this.loadPermissionBreakdown();
  }

  loadUserProfile() {
    // Base local para no dejar la pantalla vacía mientras carga desde BD.
    this.profileData = {
      nombreCompleto: localStorage.getItem('nombreCompleto') || 'Juan Pérez',
      usuario: localStorage.getItem('usuario') || 'juanperez',
      email: localStorage.getItem('email') || 'juan@example.com',
      telefono: localStorage.getItem('telefono') || '1234567890',
      fechaNacimiento: localStorage.getItem('fechaNacimiento') || '1990-05-15',
      direccion: localStorage.getItem('direccion') || 'Calle Principal 123'
    };

    this.permissionsService.getCurrentUser().subscribe(async (user) => {
      if (user?.username) {
        this.profileData.usuario = user.username;
        this.editData.usuario = user.username;
      }
      if (user?.email) {
        this.profileData.email = user.email;
        this.editData.email = user.email;
        // Prioriza datos reales de Supabase para que coincidan con la BD.
        await this.loadProfileFromDatabase(user.email);
        await this.loadAssignedTicketsFromDatabase();
      }
    });

    this.editData = { ...this.profileData };
  }

  private async loadProfileFromDatabase(email: string): Promise<void> {
    try {
      const dbUser = await this.supabaseService.getUsuarioByEmail(email);
      if (!dbUser) {
        return;
      }

      this.currentUserDbId = typeof dbUser.id === 'number' ? dbUser.id : null;

      const fechaBD = this.normalizeDateToIso(dbUser.fecha_inicio);
      this.profileData = {
        nombreCompleto: dbUser.nombre_completo ?? this.profileData.nombreCompleto,
        usuario: dbUser.username ?? this.profileData.usuario,
        email: dbUser.email ?? this.profileData.email,
        telefono: dbUser.telefono ?? this.profileData.telefono,
        fechaNacimiento: fechaBD ?? this.profileData.fechaNacimiento,
        direccion: dbUser.direccion ?? this.profileData.direccion,
      };
      this.editData = { ...this.profileData };
    } catch (error) {
      console.error('No se pudo cargar perfil desde Supabase:', error);
    }
  }

  private normalizeDateToIso(value: unknown): string | null {
    if (typeof value !== 'string' || value.trim().length === 0) {
      return null;
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return value;
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return date.toISOString().split('T')[0];
  }

  loadAssignedTickets() {
    // kept for backwards compatibility; real data comes from loadAssignedTicketsFromDatabase()
    this.recalculateSummary();
  }

  private async loadAssignedTicketsFromDatabase(): Promise<void> {
    if (!this.currentUserDbId) return;
    try {
      const allTickets = await this.ticketDataService.loadTickets();
      const mine = allTickets.filter((t) => t.assignedToId === this.currentUserDbId);
      this.assignedTickets = mine.map((t) => ({
        id: t.id,
        titulo: t.title,
        estado: this.mapEstado(t.status),
        prioridad: t.priority === 'Urgente' || t.priority === 'Alta' ? 'Alta' : t.priority === 'Media' ? 'Media' : 'Baja',
        fechaLimite: t.dueDate || 'Sin fecha',
      }));
      this.recalculateSummary();
    } catch (error) {
      console.error('Error cargando tickets asignados:', error);
    }
  }

  private mapEstado(status: string): AssignedTicket['estado'] {
    switch (status) {
      case 'En Progreso': return 'En progreso';
      case 'Hecho': return 'Hecho';
      case 'Bloqueado': return 'Revision';
      default: return 'Pendiente';
    }
  }

  loadPermissionBreakdown() {
    this.permissionsService.getPermissionBreakdown().subscribe((breakdown) => {
      this.directPermissions = breakdown.directPermissions;
      this.groupPermissions = breakdown.groupPermissions;
      this.effectivePermissions = breakdown.effectivePermissions;
    });
  }

  recalculateSummary() {
    this.pendingCount = this.assignedTickets.filter((t) => t.estado === 'Pendiente').length;
    this.inProgressCount = this.assignedTickets.filter((t) => t.estado === 'En progreso').length;
    this.doneCount = this.assignedTickets.filter((t) => t.estado === 'Hecho').length;
  }

  getEstadoSeverity(estado: AssignedTicket['estado']): 'warn' | 'info' | 'success' | 'secondary' {
    switch (estado) {
      case 'Pendiente':
        return 'warn';
      case 'En progreso':
        return 'info';
      case 'Hecho':
        return 'success';
      default:
        return 'secondary';
    }
  }

  getPrioridadSeverity(prioridad: AssignedTicket['prioridad']): 'danger' | 'warn' | 'info' {
    switch (prioridad) {
      case 'Alta':
        return 'danger';
      case 'Media':
        return 'warn';
      default:
        return 'info';
    }
  }

  toggleEditMode() {
    this.isEditMode = !this.isEditMode;
    if (!this.isEditMode) {
      this.editData = { ...this.profileData };
    }
  }

  async saveProfile() {
    this.profileData = { ...this.editData };

    const dbUserId = this.currentUserDbId
      ?? (await this.supabaseService.getUsuarioByEmail(this.profileData.email))?.id
      ?? null;

    if (typeof dbUserId === 'number') {
      await this.supabaseService.updateUsuario(dbUserId, {
        nombre_completo: this.profileData.nombreCompleto,
        username: this.profileData.usuario,
        email: this.profileData.email.trim().toLowerCase(),
        telefono: this.profileData.telefono,
        direccion: this.profileData.direccion,
        fecha_inicio: this.normalizeDateToIso(this.profileData.fechaNacimiento),
      });
      this.currentUserDbId = dbUserId;
    }

    // Save to localStorage for now
    localStorage.setItem('nombreCompleto', this.profileData.nombreCompleto);
    localStorage.setItem('usuario', this.profileData.usuario);
    localStorage.setItem('email', this.profileData.email);
    localStorage.setItem('telefono', this.profileData.telefono);
    localStorage.setItem('fechaNacimiento', this.profileData.fechaNacimiento);
    localStorage.setItem('direccion', this.profileData.direccion);
    
    this.isEditMode = false;
    this.messageService.add({
      severity: 'success',
      summary: 'Éxito',
      detail: 'Perfil actualizado correctamente en la app y en Supabase'
    });
  }

  cancel() {
    this.editData = { ...this.profileData };
    this.isEditMode = false;
  }
}