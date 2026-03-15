import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CardModule } from 'primeng/card';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { Group, GroupService } from '../../services/group.service';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { PermissionsService } from '../../services/permissions-state.service';
import { TicketCreationService } from '../../services/ticket-creation.service';
import { Router, RouterLink } from '@angular/router';

interface Ticket {
  id: number;
  title: string;
  assignee: string | null;
  status: 'Pendiente' | 'En Progreso' | 'Hecho' | 'Bloqueado';
  createdAt: Date;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    CardModule,
    ProgressSpinnerModule,
    ButtonModule,
    TableModule,
    TagModule,
    ToastModule,
    HasPermissionDirective,
    RouterLink,
  ],
  templateUrl: './home.html',
  styleUrls: ['./home.css'],
  providers: [MessageService],
})
export class Home implements OnInit {
  readonly statusFilters: Array<'Todos' | Ticket['status']> = ['Todos', 'Pendiente', 'En Progreso', 'Hecho', 'Bloqueado'];

  isLoading = true;
  groups: Group[] = [];
  selectedGroup: Group | null = null;
  canViewGroups = true;
  currentUsername = 'Usuario Demo';
  selectedStatusFilter: 'Todos' | Ticket['status'] = 'Todos';

  recentTickets: Ticket[] = [];
  assignedTickets: Ticket[] = [];
  pendingCount = 0;
  inProgressCount = 0;
  doneCount = 0;
  blockedCount = 0;
  totalTickets = 0;

  constructor(
    private groupService: GroupService,
    private messageService: MessageService,
    private permissionsService: PermissionsService,
    private ticketCreationService: TicketCreationService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.permissionsService.getPermissions().subscribe((perms) => {
      this.canViewGroups = perms.includes('groups_view');

      if (!this.canViewGroups) {
        this.selectedGroup = null;
        this.groupService.clearSelectedGroup();
        this.resetTickets();
        this.groups = [];
        return;
      }

      this.refreshGroupContext();
    });

    this.permissionsService.getCurrentUser().subscribe((user) => {
      if (user?.username) {
        this.currentUsername = user.username;
        this.refreshGroupContext();
      }
    });

    this.groupService.selectedGroup$.subscribe((group) => {
      this.selectedGroup = group;

      if (group) {
        this.loadDashboardData(group.id);
        return;
      }

      this.resetTickets();
    });

    setTimeout(() => {
      this.refreshGroupContext();

      this.isLoading = false;
    }, 450);
  }

  selectGroup(group: Group): void {
    this.selectedGroup = group;
    this.groupService.setSelectedGroup(group);
    this.loadDashboardData(group.id);
  }

  clearSelectedGroup(): void {
    this.selectedGroup = null;
    this.groupService.clearSelectedGroup();
    this.selectedStatusFilter = 'Todos';
    this.resetTickets();
  }

  setStatusFilter(filter: 'Todos' | Ticket['status']): void {
    this.selectedStatusFilter = filter;
  }

  createTicket(): void {
    this.ticketCreationService.triggerCreateDialog();
    this.router.navigate(['/tickets']);
  }

  private refreshGroupContext(): void {
    if (!this.canViewGroups) {
      this.groups = [];
      this.selectedGroup = null;
      return;
    }

    this.groups = this.groupService.getGroupsForCurrentUser();
    this.groupService.ensureSelectedGroupForCurrentUser();
    this.selectedGroup = this.groupService.getSelectedGroup();
  }

  getStatusSeverity(status: Ticket['status']): 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' {
    switch (status) {
      case 'Pendiente':
        return 'warn';
      case 'En Progreso':
        return 'info';
      case 'Hecho':
        return 'success';
      case 'Bloqueado':
        return 'danger';
      default:
        return 'secondary';
    }
  }

  private loadDashboardData(groupId: number): void {
    this.recentTickets = this.getMockTicketsByGroup(groupId);
    this.assignedTickets = this.recentTickets.filter((t) => t.assignee === this.currentUsername).slice(0, 5);
    this.pendingCount = this.recentTickets.filter((t) => t.status === 'Pendiente').length;
    this.inProgressCount = this.recentTickets.filter((t) => t.status === 'En Progreso').length;
    this.doneCount = this.recentTickets.filter((t) => t.status === 'Hecho').length;
    this.blockedCount = this.recentTickets.filter((t) => t.status === 'Bloqueado').length;
    this.totalTickets = this.recentTickets.length;
  }

  private resetTickets(): void {
    this.recentTickets = [];
    this.assignedTickets = [];
    this.pendingCount = 0;
    this.inProgressCount = 0;
    this.doneCount = 0;
    this.blockedCount = 0;
    this.totalTickets = 0;
  }

  private getMockTicketsByGroup(groupId: number): Ticket[] {
    const now = new Date();
    const baseTickets: Record<number, Ticket[]> = {
      1: [
        { id: 101, title: 'Refactor modulo auth', assignee: 'Usuario Demo', status: 'En Progreso', createdAt: new Date(now.getTime() - 3600000) },
        { id: 102, title: 'Corregir validaciones login', assignee: 'Luis', status: 'Pendiente', createdAt: new Date(now.getTime() - 7200000) },
        { id: 103, title: 'Actualizar estilos dashboard', assignee: 'Usuario Demo', status: 'Hecho', createdAt: new Date(now.getTime() - 10800000) },
        { id: 104, title: 'Optimizar build Angular', assignee: 'Diana', status: 'Bloqueado', createdAt: new Date(now.getTime() - 14400000) },
      ],
      2: [
        { id: 201, title: 'Responder ticket #550', assignee: 'Carla', status: 'Pendiente', createdAt: new Date(now.getTime() - 3400000) },
        { id: 202, title: 'Escalar incidencia API', assignee: 'Usuario Demo', status: 'En Progreso', createdAt: new Date(now.getTime() - 6800000) },
        { id: 203, title: 'Cerrar caso de facturacion', assignee: 'Noe', status: 'Hecho', createdAt: new Date(now.getTime() - 9800000) },
      ],
      3: [
        { id: 301, title: 'Investigacion de onboarding', assignee: 'Usuario Demo', status: 'En Progreso', createdAt: new Date(now.getTime() - 2600000) },
        { id: 302, title: 'Test de usabilidad interno', assignee: null, status: 'Pendiente', createdAt: new Date(now.getTime() - 5600000) },
        { id: 303, title: 'Documentar guia visual', assignee: 'Ivan', status: 'Hecho', createdAt: new Date(now.getTime() - 8600000) },
      ],
    };

    return baseTickets[groupId] ?? [];
  }

  getFilteredTicketsByStatus(status: Ticket['status']): Ticket[] {
    const byStatus = this.recentTickets.filter((t) => t.status === status);
    if (this.selectedStatusFilter === 'Todos') {
      return byStatus;
    }
    return this.selectedStatusFilter === status ? byStatus : [];
  }
}
