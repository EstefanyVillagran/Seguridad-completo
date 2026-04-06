import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { FormsModule } from '@angular/forms';
import { MessageService, SelectItem } from 'primeng/api';
import { ToastModule } from 'primeng/toast';
import { TableModule } from 'primeng/table';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Subject } from 'rxjs';
import { takeUntil, distinctUntilChanged } from 'rxjs/operators';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { PermissionsService } from '../../services/permissions-state.service';
import { TicketCreationService } from '../../services/ticket-creation.service';
import { GroupService } from '../../services/group.service';
import { SupabaseService } from '../../services/supabase.service';
import { TicketDataService, TicketView } from '../../services/ticket-data.service';

@Component({
  selector: 'app-ticket',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    TagModule,
    CardModule,
    DialogModule,
    InputTextModule,
    SelectModule,
    TableModule,
    ToastModule,
    ToggleSwitchModule,
    HasPermissionDirective,
  ],
  templateUrl: './tickets.html',
  styleUrl: './tickets.css',
  providers: [MessageService],
})
export class Ticket implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private currentPermissions: string[] = [];
  tickets: TicketView[] = [];
  draggingTicketId: number | null = null;
  private isDraggingInProgress = false;
  showDialog = false;
  selectedTicket: TicketView | null = null;
  originalTicketSnapshot: TicketView | null = null;
  currentUsername = 'Usuario Demo';
  currentUserEmail = '';
  currentUserId: number | null = null;
  currentGroupId: number | null = null;
  newComment = '';
  currentView: 'kanban' | 'table' = 'kanban';
  searchTerm = '';
  statusFilter: 'Todos' | TicketView['status'] = 'Todos';
  priorityFilter: 'Todas' | TicketView['priority'] = 'Todas';
  assigneeFilter: 'Todos' | string = 'Todos';
  sortBy: 'id' | 'title' | 'status' | 'assignedTo' | 'priority' | 'dueDate' = 'dueDate';
  sortDirection: 'asc' | 'desc' = 'asc';
  quickFilter: 'none' | 'myTickets' | 'unassigned' | 'highPriority' = 'none';

  readonly columns: Array<TicketView['status']> = ['Pendiente', 'En Progreso', 'Hecho', 'Bloqueado'];
  assigneeOptions: SelectItem[] = [{ label: 'Sin asignar', value: '' }];
  readonly priorityOptions: SelectItem[] = [
    { label: 'Urgente', value: 'Urgente' },
    { label: 'Alta', value: 'Alta' },
    { label: 'Media', value: 'Media' },
    { label: 'Baja', value: 'Baja' },
  ];
  readonly statusOptions: SelectItem[] = this.columns.map((status) => ({ label: status, value: status }));
  readonly tableStatusFilterOptions: SelectItem[] = [
    { label: 'Todos', value: 'Todos' },
    ...this.columns.map((status) => ({ label: status, value: status })),
  ];
  readonly tablePriorityFilterOptions: SelectItem[] = [
    { label: 'Todas', value: 'Todas' },
    ...this.priorityOptions,
  ];
  readonly sortByOptions: SelectItem[] = [
    { label: 'ID', value: 'id' },
    { label: 'Titulo', value: 'title' },
    { label: 'Estado', value: 'status' },
    { label: 'Asignado a', value: 'assignedTo' },
    { label: 'Prioridad', value: 'priority' },
    { label: 'Fecha limite', value: 'dueDate' },
  ];
  readonly sortDirectionOptions: SelectItem[] = [
    { label: 'Ascendente', value: 'asc' },
    { label: 'Descendente', value: 'desc' },
  ];

  formModel: TicketView = this.createEmptyTicket();

  constructor(
    private messageService: MessageService,
    private permissionsService: PermissionsService,
    private ticketCreationService: TicketCreationService,
    private ticketDataService: TicketDataService,
    private groupService: GroupService,
    private supabaseService: SupabaseService,
  ) {}

  ngOnInit(): void {
    this.permissionsService.getPermissions()
      .pipe(takeUntil(this.destroy$), distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)))
      .subscribe((perms) => { this.currentPermissions = perms; });

    this.permissionsService.getCurrentUser()
      .pipe(takeUntil(this.destroy$), distinctUntilChanged((a, b) => a?.email === b?.email))
      .subscribe(async (user) => {
        if (!user?.email) return;
        if (user.username) this.currentUsername = user.username;
        this.currentUserEmail = user.email;
        const dbUser = await this.supabaseService.getUsuarioByEmail(user.email);
        this.currentUserId = dbUser?.id ?? null;
        await this.loadAssignableUsers();
        await this.reloadTickets();
      });

    this.ticketCreationService.openCreateDialog$
      .pipe(takeUntil(this.destroy$))
      .subscribe((shouldOpen) => {
        if (shouldOpen) this.openCreateTicket();
      });

    this.groupService.selectedGroup$
      .pipe(takeUntil(this.destroy$), distinctUntilChanged((a, b) => a?.id === b?.id))
      .subscribe(async (group) => {
        this.currentGroupId = group?.id ?? null;
        await this.reloadTickets();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  getTicketsByStatus(status: TicketView['status']): TicketView[] {
    return this.tickets.filter((ticket) => ticket.status === status && this.applyQuickFilter(ticket));
  }

  onDragStart(event: DragEvent, ticket: TicketView): void {
    if (!this.canChangeStatus(ticket)) {
      return;
    }

    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(ticket.id));
    }

    this.isDraggingInProgress = true;
    this.draggingTicketId = ticket.id;
  }

  onDragEnd(): void {
    // Delay minimo para evitar que el click de final de drag abra el modal.
    setTimeout(() => {
      this.isDraggingInProgress = false;
      this.draggingTicketId = null;
    }, 120);
  }

  onTicketClick(ticket: TicketView): void {
    if (this.isDraggingInProgress) {
      return;
    }
    this.openEditTicket(ticket);
  }

  async onDrop(status: TicketView['status']): Promise<void> {
    if (this.draggingTicketId === null) {
      return;
    }

    const ticket = this.tickets.find((item) => item.id === this.draggingTicketId);
    if (!ticket) {
      this.draggingTicketId = null;
      return;
    }

    if (!this.canChangeStatus(ticket)) {
      this.draggingTicketId = null;
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin permiso',
        detail: 'Solo creador o asignado pueden cambiar estado.',
      });
      return;
    }

    if (ticket.status === status) {
      this.draggingTicketId = null;
      return;
    }

    try {
      await this.ticketDataService.updateTicket({
        ticketId: ticket.id,
        groupId: ticket.groupId,
        title: ticket.title,
        description: ticket.description,
        authorId: ticket.createdById ?? this.currentUserId ?? 0,
        assignedToId: ticket.assignedToId,
        status,
        priority: ticket.priority,
        createdAt: ticket.createdAt,
        dueDate: ticket.dueDate,
      });
      this.draggingTicketId = null;
      await this.reloadTickets();
      this.messageService.add({
        severity: 'success',
        summary: 'Estado actualizado',
        detail: `Ticket #${ticket.id} movido a ${status}`,
      });
    } catch (error) {
      console.error('Error actualizando estado del ticket:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se pudo actualizar el estado del ticket.',
      });
    }
  }

  allowDrop(event: DragEvent): void {
    event.preventDefault();
  }

  onCardDrop(event: DragEvent, status: TicketView['status']): void {
    event.preventDefault();
    event.stopPropagation();
    this.onDrop(status);
  }

  openCreateTicket(): void {
    this.selectedTicket = null;
    this.originalTicketSnapshot = null;
    this.newComment = '';
    this.formModel = this.createEmptyTicket();
    this.showDialog = true;
  }

  openEditTicket(ticket: TicketView): void {
    this.selectedTicket = ticket;
    this.newComment = '';
    this.originalTicketSnapshot = this.cloneTicket(ticket);
    this.formModel = this.cloneTicket(ticket);
    this.showDialog = true;
  }

  async addComment(): Promise<void> {
    if (!this.canComment()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin permiso',
        detail: 'Solo creador o asignado pueden comentar.',
      });
      return;
    }

    const message = this.newComment.trim();
    if (!message) {
      return;
    }

    if (!this.selectedTicket || !this.currentUserId) {
      return;
    }

    try {
      await this.ticketDataService.addComment(this.selectedTicket.id, this.currentUserId, message);
      const refreshed = await this.ticketDataService.loadTicketById(this.selectedTicket.id);
      this.selectedTicket = refreshed;
      this.formModel = this.cloneTicket(refreshed);
      this.originalTicketSnapshot = this.cloneTicket(refreshed);
      this.newComment = '';
    } catch (error) {
      console.error('Error agregando comentario:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se pudo guardar el comentario.',
      });
    }
  }

  async saveTicket(): Promise<void> {
    if (!this.canSaveChanges()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin permiso',
        detail: 'No tienes permisos para guardar cambios en este ticket.',
      });
      return;
    }

    if (!this.formModel.title.trim()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Campos incompletos',
        detail: 'El título del ticket es obligatorio.',
      });
      return;
    }

    if (!this.currentUserId || !this.currentGroupId) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Falta contexto',
        detail: 'Selecciona un grupo válido y vuelve a intentarlo.',
      });
      return;
    }

    try {
      if (this.selectedTicket) {
        await this.ticketDataService.updateTicket({
          ticketId: this.formModel.id,
          groupId: this.formModel.groupId,
          title: this.formModel.title,
          description: this.formModel.description,
          authorId: this.formModel.createdById ?? this.currentUserId,
          assignedToId: this.formModel.assignedToId,
          status: this.formModel.status,
          priority: this.formModel.priority,
          createdAt: this.formModel.createdAt,
          dueDate: this.formModel.dueDate,
        });
        this.messageService.add({
          severity: 'success',
          summary: 'Ticket actualizado',
          detail: `Se guardaron cambios del ticket #${this.formModel.id}`,
        });
      } else {
        const created = await this.ticketDataService.createTicket({
          groupId: this.currentGroupId,
          title: this.formModel.title,
          description: this.formModel.description,
          authorId: this.currentUserId,
          assignedToId: this.formModel.assignedToId,
          status: this.formModel.status,
          priority: this.formModel.priority,
          createdAt: this.formModel.createdAt,
          dueDate: this.formModel.dueDate,
        });
        this.messageService.add({
          severity: 'success',
          summary: 'Ticket creado',
          detail: `Se creo el ticket #${created.id}`,
        });
      }

      this.showDialog = false;
      await this.reloadTickets();
    } catch (error) {
      console.error('Error guardando ticket:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: error instanceof Error ? error.message : 'No se pudo guardar el ticket.',
      });
    }
  }

  private hasTicketManage(): boolean {
    return this.currentPermissions.includes('ticket:manage')
      || this.currentPermissions.includes('ticket:edit');
  }

  canEditAllFields(): boolean {
    return !this.selectedTicket || this.hasTicketManage() || this.formModel.createdBy === this.currentUsername;
  }

  canChangeStatus(ticket: TicketView = this.formModel): boolean {
    return this.hasTicketManage()
      || ticket.createdBy === this.currentUsername
      || ticket.assignedTo === this.currentUsername;
  }

  canComment(): boolean {
    return this.currentPermissions.includes('ticket:edit:comment') || this.canChangeStatus();
  }

  canSaveChanges(): boolean {
    return !this.selectedTicket || this.hasTicketManage() || this.canChangeStatus();
  }

  getPrioritySeverity(priority: TicketView['priority']): 'danger' | 'warn' | 'info' | 'secondary' {
    switch (priority) {
      case 'Urgente':
      case 'Alta':
        return 'danger';
      case 'Media':
        return 'warn';
      case 'Baja':
      default:
        return 'info';
    }
  }

  getPriorityLabel(priority: string): string {
    return priority;
  }

  getColumnCount(status: TicketView['status']): number {
    return this.getTicketsByStatus(status).length;
  }

  get assigneeFilterOptions(): SelectItem[] {
    const values = Array.from(new Set(this.tickets.map((ticket) => ticket.assignedTo).filter((value) => value)));
    return [
      { label: 'Todos', value: 'Todos' },
      ...values.map((value) => ({ label: value, value })),
    ];
  }

  get filteredTableTickets(): TicketView[] {
    const normalizedSearch = this.searchTerm.trim().toLowerCase();

    const filtered = this.tickets.filter((ticket) => {
      const byStatus = this.statusFilter === 'Todos' || ticket.status === this.statusFilter;
      const byPriority = this.priorityFilter === 'Todas' || ticket.priority === this.priorityFilter;
      const byAssignee = this.assigneeFilter === 'Todos' || ticket.assignedTo === this.assigneeFilter;
      const bySearch = !normalizedSearch
        || ticket.title.toLowerCase().includes(normalizedSearch)
        || String(ticket.id).includes(normalizedSearch);
      const byQuickFilter = this.applyQuickFilter(ticket);

      return byStatus && byPriority && byAssignee && bySearch && byQuickFilter;
    });

    const sorted = [...filtered].sort((a, b) => {
      const first = this.getSortValue(a, this.sortBy);
      const second = this.getSortValue(b, this.sortBy);

      if (first < second) {
        return this.sortDirection === 'asc' ? -1 : 1;
      }
      if (first > second) {
        return this.sortDirection === 'asc' ? 1 : -1;
      }
      return 0;
    });

    return sorted;
  }

  clearTableFilters(): void {
    this.searchTerm = '';
    this.statusFilter = 'Todos';
    this.priorityFilter = 'Todas';
    this.assigneeFilter = 'Todos';
    this.sortBy = 'dueDate';
    this.sortDirection = 'asc';
    this.quickFilter = 'none';
  }

  setQuickFilter(filter: 'none' | 'myTickets' | 'unassigned' | 'highPriority'): void {
    this.quickFilter = filter;
  }

  private applyQuickFilter(ticket: TicketView): boolean {
    switch (this.quickFilter) {
      case 'myTickets':
        return ticket.assignedTo === this.currentUsername;
      case 'unassigned':
        return !ticket.assignedTo || ticket.assignedTo.trim() === '';
      case 'highPriority':
        return ticket.priority === 'Urgente' || ticket.priority === 'Alta';
      case 'none':
      default:
        return true;
    }
  }

  private createEmptyTicket(): TicketView {
    const today = this.formatDateOffset(0);
    return {
      id: 0,
      groupId: this.currentGroupId ?? 0,
      groupName: '',
      title: '',
      description: '',
      priority: 'Media',
      status: 'Pendiente',
      assignedTo: '',
      assignedToId: null,
      createdBy: this.currentUsername,
      createdById: this.currentUserId,
      createdAt: today,
      dueDate: today,
      comments: [],
      history: [],
    };
  }

  private cloneTicket(ticket: TicketView): TicketView {
    return {
      ...ticket,
      comments: ticket.comments.map((comment) => ({ ...comment })),
      history: ticket.history.map((entry) => ({ ...entry })),
    };
  }

  private formatDateOffset(daysFromToday: number): string {
    const date = new Date();
    date.setDate(date.getDate() + daysFromToday);
    return date.toISOString().split('T')[0];
  }

  private timestampNow(): string {
    return new Date().toLocaleString();
  }

  private getSortValue(
    ticket: TicketView,
    field: 'id' | 'title' | 'status' | 'assignedTo' | 'priority' | 'dueDate'
  ): string | number {
    if (field === 'id') {
      return ticket.id;
    }

    if (field === 'dueDate') {
      return ticket.dueDate ? new Date(ticket.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    }

    return String(ticket[field]).toLowerCase();
  }

  private async reloadTickets(): Promise<void> {
    const groupIds = this.currentGroupId ? [this.currentGroupId] : this.groupService.getGroupsForCurrentUser().map((group) => group.id);
    this.tickets = await this.ticketDataService.loadTickets(groupIds.length > 0 ? groupIds : undefined);
  }

  private async loadAssignableUsers(): Promise<void> {
    const options = await this.ticketDataService.loadAssignableUsers(this.currentGroupId ?? undefined);
    this.assigneeOptions = options.map((option) => ({
      label: option.label,
      value: option.value,
    }));
  }
}