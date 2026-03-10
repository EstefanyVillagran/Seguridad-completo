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
import { PermissionsService } from '../../services/permissions-state.service';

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

  pendingCount = 0;
  inProgressCount = 0;
  doneCount = 0;

  constructor(
    private messageService: MessageService,
    private permissionsService: PermissionsService
  ) {}

  ngOnInit() {
    this.loadUserProfile();
    this.loadAssignedTickets();
  }

  loadUserProfile() {
    // In a real app, this would fetch from AuthService or UserService
    // For now, using mock data from registration
    this.profileData = {
      nombreCompleto: localStorage.getItem('nombreCompleto') || 'Juan Pérez',
      usuario: localStorage.getItem('usuario') || 'juanperez',
      email: localStorage.getItem('email') || 'juan@example.com',
      telefono: localStorage.getItem('telefono') || '1234567890',
      fechaNacimiento: localStorage.getItem('fechaNacimiento') || '1990-05-15',
      direccion: localStorage.getItem('direccion') || 'Calle Principal 123'
    };

    this.permissionsService.getCurrentUser().subscribe((user) => {
      if (user?.username) {
        this.profileData.usuario = user.username;
        this.editData.usuario = user.username;
      }
      if (user?.email) {
        this.profileData.email = user.email;
        this.editData.email = user.email;
      }
    });

    this.editData = { ...this.profileData };
  }

  loadAssignedTickets() {
    this.assignedTickets = [
      { id: 102, titulo: 'Actualizar dashboard de soporte', estado: 'En progreso', prioridad: 'Media', fechaLimite: '2026-03-14' },
      { id: 108, titulo: 'Corregir bug en exportacion CSV', estado: 'Pendiente', prioridad: 'Alta', fechaLimite: '2026-03-12' },
      { id: 111, titulo: 'Ajustar copy de onboarding', estado: 'Hecho', prioridad: 'Baja', fechaLimite: '2026-03-09' },
      { id: 115, titulo: 'Revisar permisos por rol', estado: 'En progreso', prioridad: 'Alta', fechaLimite: '2026-03-16' },
    ];
    this.recalculateSummary();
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

  saveProfile() {
    this.profileData = { ...this.editData };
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
      detail: 'Perfil actualizado correctamente'
    });
  }

  cancel() {
    this.editData = { ...this.profileData };
    this.isEditMode = false;
  }
}