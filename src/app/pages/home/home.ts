import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { MessageService } from 'primeng/api';
import { Subject } from 'rxjs';
import { takeUntil, distinctUntilChanged } from 'rxjs/operators';
import { Group, GroupService } from '../../services/group.service';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { PermissionsService } from '../../services/permissions-state.service';
import { TicketCreationService } from '../../services/ticket-creation.service';
import { Router, RouterLink } from '@angular/router';
import { TicketDataService } from '../../services/ticket-data.service';

interface Ticket {
  id: number;
  title: string;
  assignee: string | null;
  priority: 'Alta' | 'Media' | 'Baja';
  status: 'Pendiente' | 'En Progreso' | 'Hecho' | 'Bloqueado';
  createdAt: Date;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    CardModule,
    ProgressSpinnerModule,
    ButtonModule,
    TableModule,
    TagModule,
    ToastModule,
    ToggleSwitchModule,
    HasPermissionDirective,
    RouterLink,
  ],
  templateUrl: './home.html',
  styleUrls: ['./home.css'],
  providers: [MessageService],
})
export class Home implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private isRefreshing = false;
  readonly statusFilters: Array<'Todos' | Ticket['status']> = ['Todos', 'Pendiente', 'En Progreso', 'Hecho', 'Bloqueado'];

  isLoading = true;
  groups: Group[] = [];
  selectedGroup: Group | null = null;
  canViewGroups = true;
  canViewTickets = false;
  currentUsername = 'Usuario Demo';
  selectedStatusFilter: 'Todos' | Ticket['status'] = 'Todos';
  currentView: 'kanban' | 'list' = 'kanban';
  quickFilter: 'none' | 'myTickets' | 'unassigned' | 'highPriority' = 'none';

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
    private router: Router,
    private ticketDataService: TicketDataService,
  ) {}

  ngOnInit(): void {
    this.permissionsService.getPermissions()
      .pipe(takeUntil(this.destroy$), distinctUntilChanged((a, b) => a.join(',') === b.join(',')))
      .subscribe((perms) => {
        this.canViewGroups = perms.includes('group:view');
        this.canViewTickets = perms.includes('ticket:view');

        if (!this.canViewGroups) {
          this.selectedGroup = null;
          this.groupService.clearSelectedGroup();
          this.resetTickets();
          this.groups = [];
          return;
        }

        void this.refreshGroupContext();
      });

    this.permissionsService.getCurrentUser()
      .pipe(takeUntil(this.destroy$), distinctUntilChanged((a, b) => a?.email === b?.email))
      .subscribe((user) => {
        if (user?.username) this.currentUsername = user.username;
      });

    this.groupService.selectedGroup$
      .pipe(takeUntil(this.destroy$), distinctUntilChanged((a, b) => a?.id === b?.id))
      .subscribe(async (group) => {
        if (!this.canViewTickets) {
          this.selectedGroup = null;
          this.resetTickets();
          return;
        }

        this.selectedGroup = group;

        if (group) {
          await this.loadDashboardData(group.id);
          return;
        }

        this.resetTickets();
      });

    setTimeout(() => { this.isLoading = false; }, 450);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  async selectGroup(group: Group): Promise<void> {
    if (!this.canViewTickets) {
      return;
    }

    this.selectedGroup = group;
    this.groupService.setSelectedGroup(group);
    await this.loadDashboardData(group.id);
  }

  clearSelectedGroup(): void {
    this.selectedGroup = null;
    this.groupService.clearSelectedGroup();
    this.currentView = 'kanban';
    this.selectedStatusFilter = 'Todos';
    this.resetTickets();
  }

  setStatusFilter(filter: 'Todos' | Ticket['status']): void {
    this.selectedStatusFilter = filter;
  }

  setQuickFilter(filter: 'none' | 'myTickets' | 'unassigned' | 'highPriority'): void {
    this.quickFilter = filter;
    this.recalculateDashboardCounters();
  }

  createTicket(): void {
    this.ticketCreationService.triggerCreateDialog();
    this.router.navigate(['/tickets']);
  }

  private async refreshGroupContext(): Promise<void> {
    if (this.isRefreshing) return;
    this.isRefreshing = true;
    try {
      if (!this.canViewGroups) {
        this.groups = [];
        this.selectedGroup = null;
        return;
      }

      await this.groupService.refreshGroups();
      this.groups = this.groupService.getGroupsForCurrentUser();

      if (!this.canViewTickets) {
        this.selectedGroup = null;
        this.groupService.clearSelectedGroup();
        this.resetTickets();
        return;
      }

      this.groupService.ensureSelectedGroupForCurrentUser();
      this.selectedGroup = this.groupService.getSelectedGroup();
    } finally {
      this.isRefreshing = false;
    }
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

  private async loadDashboardData(groupId: number): Promise<void> {
    const tickets = await this.ticketDataService.loadTickets([groupId]);
    this.recentTickets = tickets.map((ticket) => ({
      id: ticket.id,
      title: ticket.title,
      assignee: ticket.assignedTo || null,
      priority: ticket.priority === 'Urgente' || ticket.priority === 'Alta' ? 'Alta' : ticket.priority === 'Media' ? 'Media' : 'Baja',
      status: ticket.status,
      createdAt: ticket.createdAt ? new Date(ticket.createdAt) : new Date(),
    }));
    this.assignedTickets = this.recentTickets.filter((t) => t.assignee === this.currentUsername).slice(0, 5);
    this.recalculateDashboardCounters();
  }

  private resetTickets(): void {
    this.recentTickets = [];
    this.assignedTickets = [];
    this.pendingCount = 0;
    this.inProgressCount = 0;
    this.doneCount = 0;
    this.blockedCount = 0;
    this.totalTickets = 0;
    this.quickFilter = 'none';
  }

  get filteredRecentTickets(): Ticket[] {
    return this.recentTickets.filter((ticket) => this.applyQuickFilter(ticket));
  }

  get filteredAssignedTickets(): Ticket[] {
    return this.assignedTickets.filter((ticket) => this.applyQuickFilter(ticket));
  }

  getFilteredTicketsByStatus(status: Ticket['status']): Ticket[] {
    const byStatus = this.filteredRecentTickets.filter((t) => t.status === status);
    if (this.selectedStatusFilter === 'Todos') {
      return byStatus;
    }
    return this.selectedStatusFilter === status ? byStatus : [];
  }

  private recalculateDashboardCounters(): void {
    const base = this.filteredRecentTickets;
    this.pendingCount = base.filter((t) => t.status === 'Pendiente').length;
    this.inProgressCount = base.filter((t) => t.status === 'En Progreso').length;
    this.doneCount = base.filter((t) => t.status === 'Hecho').length;
    this.blockedCount = base.filter((t) => t.status === 'Bloqueado').length;
    this.totalTickets = base.length;
  }

  private applyQuickFilter(ticket: Ticket): boolean {
    switch (this.quickFilter) {
      case 'myTickets':
        return ticket.assignee === this.currentUsername;
      case 'unassigned':
        return !ticket.assignee || ticket.assignee.trim() === '';
      case 'highPriority':
        return ticket.priority === 'Alta';
      case 'none':
      default:
        return true;
    }
  }
}
