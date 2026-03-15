import { Component, OnInit } from '@angular/core';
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
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { PermissionsService } from '../../services/permissions-state.service';
import { TicketCreationService } from '../../services/ticket-creation.service';

interface TicketComment {
  author: string;
  message: string;
  createdAt: string;
}

interface TicketHistoryEntry {
  action: string;
  changedBy: string;
  createdAt: string;
}

interface TicketData {
  id: number;
  title: string;
  description: string;
  priority: 'Urgente' | 'Alta' | 'Media-Alta' | 'Media' | 'Media-Baja' | 'Baja' | 'Muy Baja';
  status: 'Pendiente' | 'En progreso' | 'Revision' | 'Hecho';
  assignedTo: string;
  createdBy: string;
  createdAt: string;
  dueDate: string;
  comments: TicketComment[];
  history: TicketHistoryEntry[];
}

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
    HasPermissionDirective,
  ],
  templateUrl: './tickets.html',
  styleUrl: './tickets.css',
  providers: [MessageService],
})
export class Ticket implements OnInit {
  tickets: TicketData[] = [];
  draggingTicketId: number | null = null;
  private isDraggingInProgress = false;
  showDialog = false;
  selectedTicket: TicketData | null = null;
  originalTicketSnapshot: TicketData | null = null;
  currentUsername = 'Usuario Demo';
  newComment = '';
  currentView: 'kanban' | 'table' = 'kanban';
  searchTerm = '';
  statusFilter: 'Todos' | TicketData['status'] = 'Todos';
  priorityFilter: 'Todas' | TicketData['priority'] = 'Todas';
  assigneeFilter: 'Todos' | string = 'Todos';
  sortBy: 'id' | 'title' | 'status' | 'assignedTo' | 'priority' | 'dueDate' = 'dueDate';
  sortDirection: 'asc' | 'desc' = 'asc';
  quickFilter: 'none' | 'myTickets' | 'unassigned' | 'highPriority' = 'none';

  readonly columns: Array<TicketData['status']> = ['Pendiente', 'En progreso', 'Revision', 'Hecho'];
  readonly assigneeOptions: SelectItem[] = [
    { label: 'Usuario Demo', value: 'Usuario Demo' },
    { label: 'Frontend', value: 'Frontend' },
    { label: 'Backend', value: 'Backend' },
    { label: 'QA', value: 'QA' },
    { label: 'DevOps', value: 'DevOps' },
  ];
  readonly priorityOptions: SelectItem[] = [
    { label: 'Urgente', value: 'Urgente' },
    { label: 'Alta', value: 'Alta' },
    { label: 'Media-Alta', value: 'Media-Alta' },
    { label: 'Media', value: 'Media' },
    { label: 'Media-Baja', value: 'Media-Baja' },
    { label: 'Baja', value: 'Baja' },
    { label: 'Muy Baja', value: 'Muy Baja' },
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

  formModel: TicketData = this.createEmptyTicket();

  constructor(
    private messageService: MessageService,
    private permissionsService: PermissionsService,
    private ticketCreationService: TicketCreationService
  ) {}

  ngOnInit(): void {
    this.permissionsService.getCurrentUser().subscribe((user) => {
      if (user?.username) {
        this.currentUsername = user.username;
      }
    });

    this.ticketCreationService.openCreateDialog$.subscribe((shouldOpen) => {
      if (shouldOpen) {
        this.openCreateTicket();
      }
    });

    this.tickets = [
      {
        id: 101,
        title: 'Error en login con Microsoft',
        description: 'Usuarios reportan bloqueo al autenticarse con SSO.',
        priority: 'Urgente',
        status: 'Pendiente',
        assignedTo: 'Usuario Demo',
        createdBy: 'Usuario Demo',
        createdAt: this.formatDateOffset(0),
        dueDate: this.formatDateOffset(2),
        comments: [
          {
            author: 'Usuario Demo',
            message: 'Abro incidencia con impacto alto en autenticacion.',
            createdAt: this.timestampNow(),
          },
        ],
        history: [
          {
            action: 'Ticket creado',
            changedBy: 'Usuario Demo',
            createdAt: this.timestampNow(),
          },
        ],
      },
      {
        id: 102,
        title: 'Actualizar dashboard de soporte',
        description: 'Falta mostrar el conteo de tickets por equipo.',
        priority: 'Media',
        status: 'En progreso',
        assignedTo: 'Usuario Demo',
        createdBy: 'Usuario Demo',
        createdAt: this.formatDateOffset(-1),
        dueDate: this.formatDateOffset(3),
        comments: [],
        history: [
          {
            action: 'Ticket creado',
            changedBy: 'Usuario Demo',
            createdAt: this.timestampNow(),
          },
        ],
      },
      {
        id: 103,
        title: 'Validar copia en emails transaccionales',
        description: 'Se requiere revision de textos y placeholders.',
        priority: 'Media-Baja',
        status: 'Revision',
        assignedTo: 'Usuario Demo',
        createdBy: 'Usuario Demo',
        createdAt: this.formatDateOffset(-2),
        dueDate: this.formatDateOffset(1),
        comments: [],
        history: [
          {
            action: 'Ticket creado',
            changedBy: 'Usuario Demo',
            createdAt: this.timestampNow(),
          },
        ],
      },
      {
        id: 104,
        title: 'Corregir bug de filtros en kanban',
        description: 'El filtro por estado no persiste al refrescar vista.',
        priority: 'Alta',
        status: 'Hecho',
        assignedTo: 'Usuario Demo',
        createdBy: 'Usuario Demo',
        createdAt: this.formatDateOffset(-3),
        dueDate: this.formatDateOffset(0),
        comments: [],
        history: [
          {
            action: 'Ticket creado',
            changedBy: 'Usuario Demo',
            createdAt: this.timestampNow(),
          },
        ],
      },
    ];
  }

  getTicketsByStatus(status: TicketData['status']): TicketData[] {
    return this.tickets.filter((ticket) => ticket.status === status && this.applyQuickFilter(ticket));
  }

  onDragStart(event: DragEvent, ticket: TicketData): void {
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

  onTicketClick(ticket: TicketData): void {
    if (this.isDraggingInProgress) {
      return;
    }
    this.openEditTicket(ticket);
  }

  onDrop(status: TicketData['status']): void {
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

    const previousStatus = ticket.status;
    ticket.status = status;
    ticket.history.unshift({
      action: `Estado: ${previousStatus} -> ${status}`,
      changedBy: this.currentUsername,
      createdAt: this.timestampNow(),
    });
    this.draggingTicketId = null;

    this.messageService.add({
      severity: 'success',
      summary: 'Estado actualizado',
      detail: `Ticket #${ticket.id} movido a ${status}`,
    });
  }

  allowDrop(event: DragEvent): void {
    event.preventDefault();
  }

  onCardDrop(event: DragEvent, status: TicketData['status']): void {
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

  openEditTicket(ticket: TicketData): void {
    this.selectedTicket = ticket;
    this.newComment = '';
    this.originalTicketSnapshot = this.cloneTicket(ticket);
    this.formModel = this.cloneTicket(ticket);
    this.showDialog = true;
  }

  addComment(): void {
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

    this.formModel.comments.unshift({
      author: this.currentUsername,
      message,
      createdAt: this.timestampNow(),
    });
    this.formModel.history.unshift({
      action: 'Comentario agregado',
      changedBy: this.currentUsername,
      createdAt: this.timestampNow(),
    });
    this.newComment = '';
  }

  saveTicket(): void {
    if (!this.canSaveChanges()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin permiso',
        detail: 'No tienes permisos para guardar cambios en este ticket.',
      });
      return;
    }

    if (!this.formModel.title.trim() || !this.formModel.assignedTo || !this.formModel.createdAt) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Campos incompletos',
        detail: 'Completa titulo, asignado y fecha de creacion.',
      });
      return;
    }

    if (this.selectedTicket) {
      const index = this.tickets.findIndex((ticket) => ticket.id === this.selectedTicket?.id);
      if (index >= 0) {
        if (!this.canEditAllFields() && this.originalTicketSnapshot) {
          this.formModel.title = this.originalTicketSnapshot.title;
          this.formModel.description = this.originalTicketSnapshot.description;
          this.formModel.assignedTo = this.originalTicketSnapshot.assignedTo;
          this.formModel.priority = this.originalTicketSnapshot.priority;
          this.formModel.createdAt = this.originalTicketSnapshot.createdAt;
          this.formModel.dueDate = this.originalTicketSnapshot.dueDate;
        }

        this.appendFieldChangeHistory();
        this.tickets[index] = { ...this.formModel };
      }
      this.messageService.add({
        severity: 'success',
        summary: 'Ticket actualizado',
        detail: `Se guardaron cambios del ticket #${this.formModel.id}`,
      });
    } else {
      const nextId = Math.max(...this.tickets.map((ticket) => ticket.id), 100) + 1;
      const newTicket = {
        ...this.formModel,
        id: nextId,
        createdBy: this.currentUsername,
      };
      newTicket.history.unshift({
        action: 'Ticket creado',
        changedBy: this.currentUsername,
        createdAt: this.timestampNow(),
      });
      this.tickets.unshift(newTicket);
      this.messageService.add({
        severity: 'success',
        summary: 'Ticket creado',
        detail: `Se creo el ticket #${nextId}`,
      });
    }

    this.showDialog = false;
  }

  canEditAllFields(): boolean {
    return !this.selectedTicket || this.formModel.createdBy === this.currentUsername;
  }

  canChangeStatus(ticket: TicketData = this.formModel): boolean {
    return ticket.createdBy === this.currentUsername || ticket.assignedTo === this.currentUsername;
  }

  canComment(): boolean {
    return this.canChangeStatus();
  }

  canSaveChanges(): boolean {
    return !this.selectedTicket || this.canChangeStatus();
  }

  getPrioritySeverity(priority: TicketData['priority']): 'danger' | 'warn' | 'info' | 'secondary' {
    switch (priority) {
      case 'Urgente':
      case 'Alta':
        return 'danger';
      case 'Media-Alta':
      case 'Media':
        return 'warn';
      case 'Media-Baja':
      case 'Baja':
      case 'Muy Baja':
      default:
        return 'info';
    }
  }

  getColumnCount(status: TicketData['status']): number {
    return this.getTicketsByStatus(status).length;
  }

  get assigneeFilterOptions(): SelectItem[] {
    const values = Array.from(new Set(this.tickets.map((ticket) => ticket.assignedTo)));
    return [
      { label: 'Todos', value: 'Todos' },
      ...values.map((value) => ({ label: value, value })),
    ];
  }

  get filteredTableTickets(): TicketData[] {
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

  private applyQuickFilter(ticket: TicketData): boolean {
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

  private createEmptyTicket(): TicketData {
    const today = this.formatDateOffset(0);
    return {
      id: 0,
      title: '',
      description: '',
      priority: 'Media',
      status: 'Pendiente',
      assignedTo: 'Usuario Demo',
      createdBy: this.currentUsername,
      createdAt: today,
      dueDate: today,
      comments: [],
      history: [],
    };
  }

  private appendFieldChangeHistory(): void {
    if (!this.originalTicketSnapshot) {
      return;
    }

    const before = this.originalTicketSnapshot;
    const after = this.formModel;
    const checks: Array<[string, string, string]> = [
      ['Titulo', before.title, after.title],
      ['Descripcion', before.description, after.description],
      ['Estado', before.status, after.status],
      ['Asignado', before.assignedTo, after.assignedTo],
      ['Prioridad', before.priority, after.priority],
      ['Fecha creacion', before.createdAt, after.createdAt],
      ['Fecha limite', before.dueDate, after.dueDate],
    ];

    checks.forEach(([field, prev, curr]) => {
      if (prev !== curr) {
        this.formModel.history.unshift({
          action: `${field}: ${prev} -> ${curr}`,
          changedBy: this.currentUsername,
          createdAt: this.timestampNow(),
        });
      }
    });
  }

  private cloneTicket(ticket: TicketData): TicketData {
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
    ticket: TicketData,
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
}