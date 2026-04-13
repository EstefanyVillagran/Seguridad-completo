import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
import { DragDropModule } from 'primeng/dragdrop';
import { Subject } from 'rxjs';
import { takeUntil, distinctUntilChanged } from 'rxjs/operators';
import { ActivatedRoute } from '@angular/router';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { PermissionsService } from '../../services/permissions-state.service';
import { TicketCreationService } from '../../services/ticket-creation.service';
import { Group, GroupService } from '../../services/group.service';
import { TicketCommentView, TicketDataService, TicketHistoryEntryView, TicketView } from '../../services/ticket-data.service';
import { UsersService } from '../../services/users.service';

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
    DragDropModule,
    HasPermissionDirective,
  ],
  templateUrl: './tickets.html',
  styleUrl: './tickets.css',
  providers: [MessageService],
})
export class Ticket implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private currentPermissions: string[] = [];
  private selectedGroup: Group | null = null;
  tickets: TicketView[] = [];
  draggingTicketId: number | null = null;
  private draggedTicket: TicketView | null = null;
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
  dropHoverStatus: TicketView['status'] | null = null;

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
    private usersService: UsersService,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    const snapshotUser: any = this.permissionsService.getCurrentUserSnapshot?.();
    const snapshotUserId = Number(snapshotUser?.userId);
    if (!Number.isNaN(snapshotUserId) && snapshotUserId > 0) {
      this.currentUserId = snapshotUserId;
    }

    this.route.queryParamMap
      .pipe(takeUntil(this.destroy$))
      .subscribe((params) => {
        const view = params.get('view');
        if (view === 'kanban') {
          this.currentView = 'kanban';
        }
        if (view === 'list' || view === 'table') {
          this.currentView = 'table';
        }
      });

    this.permissionsService.getPermissions()
      .pipe(takeUntil(this.destroy$), distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)))
      .subscribe((perms) => { this.currentPermissions = perms; });

    this.permissionsService.getCurrentUser()
      .pipe(takeUntil(this.destroy$), distinctUntilChanged((a, b) => a?.email === b?.email))
      .subscribe(async (user) => {
        if (!user?.email) return;
        if (user.username) this.currentUsername = user.username;
        this.currentUserEmail = user.email;

        const sessionUserId = Number((user as any).userId);
        if (!Number.isNaN(sessionUserId) && sessionUserId > 0) {
          this.currentUserId = sessionUserId;
        }

        const dbUser = await this.usersService.getUserByEmail(user.email);
        this.currentUserId = Number(dbUser?.id ?? this.currentUserId ?? 0) || this.currentUserId;
        await this.reloadTickets();
      });

    this.ticketCreationService.openCreateDialog$
      .pipe(takeUntil(this.destroy$))
      .subscribe((shouldOpen) => {
        if (shouldOpen) this.openCreateTicket();
      });

    this.groupService.selectedGroup$
      .pipe(takeUntil(this.destroy$), distinctUntilChanged((a: Group | null, b: Group | null) => a?.id === b?.id))
      .subscribe(async (group: Group | null) => {
        this.selectedGroup = group;
        this.currentGroupId = group?.id ?? null;
        this.updateAssigneeOptions(group);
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
    this.draggedTicket = ticket;
  }

  onDragEnd(): void {
    // Evita abrir modal por el click final del drag.
    // No limpiamos draggingTicketId aqui porque onDrop puede ejecutarse despues.
    setTimeout(() => {
      this.isDraggingInProgress = false;
    }, 120);
  }

  onTicketClick(ticket: TicketView): void {
    if (this.isDraggingInProgress) {
      return;
    }
    void this.openEditTicket(ticket);
  }

  async onDrop(status: TicketView['status'], _event?: any): Promise<void> {
    this.dropHoverStatus = null;

    const ticket = this.draggedTicket
      ? this.tickets.find((item) => item.id === this.draggedTicket?.id) ?? this.draggedTicket
      : (this.draggingTicketId !== null
        ? this.tickets.find((item) => item.id === this.draggingTicketId) ?? null
        : null);

    if (!ticket) {
      this.draggingTicketId = null;
      this.draggedTicket = null;
      return;
    }

    if (!this.canChangeStatus(ticket)) {
      this.draggingTicketId = null;
      this.draggedTicket = null;
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin permiso',
        detail: 'Solo el usuario asignado con permiso tickets:move puede cambiar estado.',
      });
      return;
    }

    if (ticket.status === status) {
      this.draggingTicketId = null;
      this.draggedTicket = null;
      return;
    }

    try {
      await this.ticketDataService.updateTicketStatus(ticket.id, status);
      this.draggingTicketId = null;
      this.draggedTicket = null;
      await this.reloadTickets();
      this.messageService.add({
        severity: 'success',
        summary: 'Estado actualizado',
        detail: `Ticket #${ticket.id} movido a ${status}`,
      });
    } catch (error) {
      this.draggingTicketId = null;
      this.draggedTicket = null;
      console.error('Error actualizando estado del ticket:', error);
      let detail = 'No se pudo actualizar el estado del ticket.';
      if (error instanceof HttpErrorResponse) {
        detail = String(error.error?.data?.[0]?.message || error.error?.message || error.message || detail);
      }
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail,
      });
    }
  }

  allowDrop(event: DragEvent): void {
    event.preventDefault();
  }

  onCardDrop(event: Event, status: TicketView['status']): void {
    this.onDrop(status, event);
  }

  onDropEnter(status: TicketView['status']): void {
    this.dropHoverStatus = status;
  }

  onDropLeave(status: TicketView['status']): void {
    if (this.dropHoverStatus === status) {
      this.dropHoverStatus = null;
    }
  }

  openCreateTicket(): void {
    this.selectedTicket = null;
    this.originalTicketSnapshot = null;
    this.newComment = '';
    this.formModel = this.createEmptyTicket();
    this.showDialog = true;
  }

  async openEditTicket(ticket: TicketView): Promise<void> {
    this.selectedTicket = ticket;
    this.newComment = '';
    this.originalTicketSnapshot = this.cloneTicket(ticket);
    this.formModel = this.cloneTicket(ticket);
    this.showDialog = true;

    try {
      const detailedTicket = await this.ticketDataService.loadTicketById(ticket.id);
      this.selectedTicket = detailedTicket;
      this.originalTicketSnapshot = this.cloneTicket(detailedTicket);
      this.formModel = this.cloneTicket(detailedTicket);
    } catch (error) {
      console.error('Error cargando detalle del ticket:', error);
    }
  }

  async addComment(): Promise<void> {
    if (!this.canComment()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin permiso',
        detail: 'Solo el creador o el asignado pueden comentar.',
      });
      return;
    }

    const message = this.newComment.trim();
    if (!message) {
      return;
    }

    if (!this.selectedTicket) {
      return;
    }

    const authorId = this.currentUserId ?? this.selectedTicket.assignedToId ?? this.selectedTicket.createdById ?? null;
    if (!authorId) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Sesion incompleta',
        detail: 'No se pudo identificar tu usuario para comentar.',
      });
      return;
    }

    try {
      await this.ticketDataService.addComment(this.selectedTicket.id, authorId, message);
      const refreshed = await this.ticketDataService.loadTicketById(this.selectedTicket.id);
      this.selectedTicket = refreshed;
      this.formModel = this.cloneTicket(refreshed);
      this.originalTicketSnapshot = this.cloneTicket(refreshed);
      this.newComment = '';
    } catch (error) {
      console.error('Error agregando comentario:', error);
      let detail = 'No se pudo guardar el comentario.';
      if (error instanceof HttpErrorResponse) {
        detail = String(error.error?.data?.[0]?.message || error.error?.message || error.message || detail);
      }
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail,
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
      let detail = 'No se pudo guardar el ticket.';
      if (error instanceof HttpErrorResponse) {
        detail = String(error.error?.data?.[0]?.message || error.error?.message || error.message || detail);
      } else if (error instanceof Error) {
        detail = error.message;
      }
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail,
      });
    }
  }

  private hasTicketManage(): boolean {
    return this.currentPermissions.includes('ticket:manage')
      || this.currentPermissions.includes('ticket:edit');
  }

  private hasMovePermission(): boolean {
    return this.currentPermissions.includes('ticket:edit:state')
      || this.currentPermissions.includes('tickets:move')
      || this.currentPermissions.includes('ticket:move');
  }

  canEditAllFields(): boolean {
    return !this.selectedTicket || this.hasTicketManage() || this.formModel.createdBy === this.currentUsername;
  }

  canChangeStatus(ticket: TicketView = this.formModel): boolean {
    const isAssignee = this.isCurrentUserAssignee(ticket);
    return this.hasMovePermission() && isAssignee;
  }

  canComment(): boolean {
    if (this.currentPermissions.includes('ticket:edit:comment')) {
      return true;
    }

    if (!this.selectedTicket) {
      return false;
    }

    return this.isCurrentUserCreator(this.selectedTicket) || this.isCurrentUserAssignee(this.selectedTicket);
  }

  canSaveChanges(): boolean {
    return !this.selectedTicket
      || this.hasTicketManage()
      || this.isCurrentUserCreator(this.formModel)
      || this.isCurrentUserAssignee(this.formModel);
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
        return this.isCurrentUserAssignee(ticket);
      case 'unassigned':
        return !ticket.assignedTo || ticket.assignedTo.trim() === '';
      case 'highPriority':
        return ticket.priority === 'Urgente' || ticket.priority === 'Alta';
      case 'none':
      default:
        return true;
    }
  }

  private isCurrentUserCreator(ticket: TicketView): boolean {
    if (this.currentUserId && ticket.createdById) {
      return Number(ticket.createdById) === Number(this.currentUserId);
    }

    const ticketCreatorEmail = String(ticket.createdByEmail || '').trim().toLowerCase();
    const currentEmail = String(this.currentUserEmail || '').trim().toLowerCase();
    if (ticketCreatorEmail && currentEmail) {
      return ticketCreatorEmail === currentEmail;
    }

    const ticketCreator = String(ticket.createdBy || '').trim().toLowerCase();
    const currentUser = String(this.currentUsername || '').trim().toLowerCase();
    return !!ticketCreator && !!currentUser && ticketCreator === currentUser;
  }

  private isCurrentUserAssignee(ticket: TicketView): boolean {
    if (this.currentUserId && ticket.assignedToId) {
      return Number(ticket.assignedToId) === Number(this.currentUserId);
    }

    const ticketAssigneeEmail = String(ticket.assignedToEmail || '').trim().toLowerCase();
    const currentEmail = String(this.currentUserEmail || '').trim().toLowerCase();
    if (ticketAssigneeEmail && currentEmail) {
      return ticketAssigneeEmail === currentEmail;
    }

    const ticketAssignee = String(ticket.assignedTo || '').trim().toLowerCase();
    const currentUser = String(this.currentUsername || '').trim().toLowerCase();
    return !!ticketAssignee && !!currentUser && ticketAssignee === currentUser;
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
      assignedToEmail: '',
      assignedToId: null,
      createdBy: this.currentUsername,
      createdByEmail: this.currentUserEmail,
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
      comments: ticket.comments.map((comment: TicketCommentView) => ({ ...comment })),
      history: ticket.history.map((entry: TicketHistoryEntryView) => ({ ...entry })),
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
    const groupIds = this.currentGroupId ? [this.currentGroupId] : this.groupService.getGroupsForCurrentUser().map((group: Group) => group.id);
    this.tickets = await this.ticketDataService.loadTickets(groupIds.length > 0 ? groupIds : undefined);
  }

  private updateAssigneeOptions(group: Group | null): void {
    const groupUsers = group?.users ?? [];
    this.assigneeOptions = [
      { label: 'Sin asignar', value: null },
      ...groupUsers.map((user) => ({
        label: user.name || user.email,
        value: Number(user.id),
      })),
    ];

    const hasSelectedAssignee = this.assigneeOptions.some((option) => option.value === this.formModel.assignedToId);
    if (!hasSelectedAssignee) {
      this.formModel.assignedToId = null;
    }
  }
}