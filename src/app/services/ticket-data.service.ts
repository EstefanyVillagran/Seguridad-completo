import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export interface TicketCommentView {
  id: number;
  author: string;
  authorId: number | null;
  message: string;
  createdAt: string;
}

export interface TicketHistoryEntryView {
  action: string;
  changedBy: string;
  createdAt: string;
}

export interface TicketView {
  id: number;
  groupId: number;
  groupName: string;
  title: string;
  description: string;
  priority: 'Urgente' | 'Alta' | 'Media' | 'Baja';
  status: 'Pendiente' | 'En Progreso' | 'Hecho' | 'Bloqueado';
  assignedTo: string;
  assignedToEmail: string;
  assignedToId: number | null;
  createdBy: string;
  createdByEmail: string;
  createdById: number | null;
  createdAt: string;
  dueDate: string;
  comments: TicketCommentView[];
  history: TicketHistoryEntryView[];
}

export interface TicketSaveInput {
  ticketId?: number;
  groupId: number;
  title: string;
  description: string;
  authorId: number;
  assignedToId: number | null;
  status: TicketView['status'];
  priority: TicketView['priority'];
  createdAt: string;
  dueDate: string;
}

const API_URL = environment.apiGatewayUrl;

@Injectable({
  providedIn: 'root',
})
export class TicketDataService {
  private usersCache: any[] | null = null;
  private usersCacheAt = 0;
  private groupsCache: any[] | null = null;
  private groupsCacheAt = 0;
  private readonly cacheTtlMs = 30000;

  constructor(private http: HttpClient) {}

  private isCacheFresh(cachedAt: number): boolean {
    return (Date.now() - cachedAt) < this.cacheTtlMs;
  }

  private async getUsers(forceRefresh = false): Promise<any[]> {
    if (!forceRefresh && this.usersCache && this.isCacheFresh(this.usersCacheAt)) {
      return this.usersCache ?? [];
    }

    const usersResponse = await firstValueFrom(this.http.get<any>(`${API_URL}/users-ms/users`));
    this.usersCache = Array.isArray(usersResponse?.data) ? usersResponse.data : [];
    this.usersCacheAt = Date.now();
    return this.usersCache ?? [];
  }

  private async getGroups(forceRefresh = false): Promise<any[]> {
    if (!forceRefresh && this.groupsCache && this.isCacheFresh(this.groupsCacheAt)) {
      return this.groupsCache ?? [];
    }

    const groupsResponse = await firstValueFrom(this.http.get<any>(`${API_URL}/groups-ms/groups`));
    this.groupsCache = Array.isArray(groupsResponse?.data) ? groupsResponse.data : [];
    this.groupsCacheAt = Date.now();
    return this.groupsCache ?? [];
  }

  async loadTickets(groupIds?: number[]): Promise<TicketView[]> {
    const [ticketsResponse, groups, users] = await Promise.all([
      firstValueFrom(this.http.get<any>(`${API_URL}/tickets-ms/tickets`)),
      this.getGroups(),
      this.getUsers(),
    ]);

    const tickets = Array.isArray(ticketsResponse?.data) ? ticketsResponse.data : [];

    const usersByEmail = new Map<string, any>(users.map((user: any) => [String(user.email || '').toLowerCase(), user]));
    const groupsById = new Map<number, any>(groups.map((group: any) => [Number(group.id), group]));

    const filtered = Array.isArray(groupIds) && groupIds.length > 0
      ? tickets.filter((ticket: any) => groupIds.includes(Number(ticket.groupId)))
      : tickets;

    return filtered
      .map((ticket: any) => {
        const author = usersByEmail.get(String(ticket.authorEmail || '').toLowerCase());
        const assignee = usersByEmail.get(String(ticket.assignedEmail || '').toLowerCase());
        const group = groupsById.get(Number(ticket.groupId));

        return {
          id: Number(ticket.id),
          groupId: Number(ticket.groupId),
          groupName: String(group?.name || `Grupo ${ticket.groupId}`),
          title: String(ticket.title || ''),
          description: String(ticket.description || ''),
          priority: this.mapPriorityFromDb(ticket.priority),
          status: this.mapStatusFromDb(ticket.status),
          assignedTo: String(assignee?.username || assignee?.name || ticket.assignedEmail || ''),
          assignedToEmail: String(ticket.assignedEmail || assignee?.email || '').toLowerCase(),
          assignedToId: assignee?.id ? Number(assignee.id) : null,
          createdBy: String(author?.username || author?.name || ticket.authorEmail || ''),
          createdByEmail: String(ticket.authorEmail || author?.email || '').toLowerCase(),
          createdById: author?.id ? Number(author.id) : null,
          createdAt: this.toIsoDate(ticket.createdAt),
          dueDate: this.toIsoDate(ticket.updatedAt),
          comments: [],
          history: [{
            action: 'Ticket cargado',
            changedBy: String(author?.username || author?.name || 'Sistema'),
            createdAt: ticket.createdAt ? new Date(ticket.createdAt).toLocaleString() : new Date().toLocaleString(),
          }],
        } as TicketView;
      })
      .sort((left: TicketView, right: TicketView) => right.id - left.id);
  }

  async createTicket(input: TicketSaveInput): Promise<TicketView> {
    const [users, groups] = await Promise.all([
      this.getUsers(),
      this.getGroups(),
    ]);
    const author = users.find((user: any) => Number(user.id) === Number(input.authorId));
    const assignee = users.find((user: any) => Number(user.id) === Number(input.assignedToId));

    const response = await firstValueFrom(this.http.post<any>(`${API_URL}/tickets-ms/tickets`, {
      title: input.title.trim(),
      description: input.description.trim(),
      groupId: input.groupId,
      authorEmail: String(author?.email || '').toLowerCase(),
      assignedEmail: String(assignee?.email || author?.email || '').toLowerCase(),
      status: this.mapStatusToApi(input.status),
      priority: this.mapPriorityToApi(input.priority),
    }));

    const created = Array.isArray(response?.data) ? response.data[0] : null;
    const group = groups.find((item: any) => Number(item.id) === Number(input.groupId));

    return {
      id: Number(created?.id || 0),
      groupId: Number(created?.groupId || input.groupId),
      groupName: String(group?.name || `Grupo ${input.groupId}`),
      title: String(created?.title || input.title),
      description: String(created?.description || input.description),
      priority: this.mapPriorityFromDb(created?.priority || input.priority),
      status: this.mapStatusFromDb(created?.status || input.status),
      assignedTo: String(assignee?.username || assignee?.name || assignee?.email || ''),
      assignedToEmail: String(assignee?.email || '').toLowerCase(),
      assignedToId: assignee?.id ? Number(assignee.id) : null,
      createdBy: String(author?.username || author?.name || author?.email || ''),
      createdByEmail: String(author?.email || '').toLowerCase(),
      createdById: author?.id ? Number(author.id) : null,
      createdAt: this.toIsoDate(created?.createdAt || new Date().toISOString()),
      dueDate: this.toIsoDate(created?.updatedAt || input.dueDate),
      comments: [],
      history: [],
    };
  }

  async updateTicket(input: TicketSaveInput): Promise<TicketView> {
    if (!input.ticketId) {
      throw new Error('Falta el id del ticket a actualizar.');
    }

    const users = await this.getUsers();
    const assignee = users.find((user: any) => Number(user.id) === Number(input.assignedToId));

    const response = await firstValueFrom(this.http.patch<any>(`${API_URL}/tickets-ms/tickets/${input.ticketId}`, {
      title: input.title.trim(),
      description: input.description.trim(),
      assignedEmail: String(assignee?.email || '').toLowerCase(),
      status: this.mapStatusToApi(input.status),
      priority: this.mapPriorityToApi(input.priority),
      dueDate: input.dueDate,
    }));

    const updated = Array.isArray(response?.data) ? response.data[0] : null;
    const all = await this.loadTickets();
    return all.find((ticket) => ticket.id === Number(updated?.id || input.ticketId)) || this.loadTicketById(input.ticketId);
  }

  async updateTicketStatus(ticketId: number, status: TicketView['status']): Promise<void> {
    await firstValueFrom(this.http.patch<any>(`${API_URL}/tickets-ms/tickets/${ticketId}/status`, {
      status: this.mapStatusToApi(status),
    }));
  }

  async addComment(ticketId: number, authorId: number, message: string): Promise<void> {
    await firstValueFrom(this.http.post<any>(`${API_URL}/tickets-ms/tickets/${ticketId}/comments`, {
      authorId,
      message: message.trim(),
    }));
  }

  async loadTicketById(ticketId: number): Promise<TicketView> {
    const [ticketResponse, commentsResponse, groups, users] = await Promise.all([
      firstValueFrom(this.http.get<any>(`${API_URL}/tickets-ms/tickets/${ticketId}`)),
      firstValueFrom(this.http.get<any>(`${API_URL}/tickets-ms/tickets/${ticketId}/comments`)),
      this.getGroups(),
      this.getUsers(),
    ]);

    const ticket = Array.isArray(ticketResponse?.data) ? ticketResponse.data[0] : null;
    if (!ticket) {
      throw new Error('No se pudo recargar el ticket solicitado.');
    }

    const comments = Array.isArray(commentsResponse?.data) ? commentsResponse.data : [];
    const usersByEmail = new Map<string, any>(users.map((user: any) => [String(user.email || '').toLowerCase(), user]));
    const group = groups.find((item: any) => Number(item.id) === Number(ticket.groupId));
    const author = usersByEmail.get(String(ticket.authorEmail || '').toLowerCase());
    const assignee = usersByEmail.get(String(ticket.assignedEmail || '').toLowerCase());

    return {
      id: Number(ticket.id),
      groupId: Number(ticket.groupId),
      groupName: String(group?.name || `Grupo ${ticket.groupId}`),
      title: String(ticket.title || ''),
      description: String(ticket.description || ''),
      priority: this.mapPriorityFromDb(ticket.priority),
      status: this.mapStatusFromDb(ticket.status),
      assignedTo: String(assignee?.username || assignee?.name || ticket.assignedEmail || ''),
      assignedToEmail: String(ticket.assignedEmail || assignee?.email || '').toLowerCase(),
      assignedToId: assignee?.id ? Number(assignee.id) : null,
      createdBy: String(author?.username || author?.name || ticket.authorEmail || ''),
      createdByEmail: String(ticket.authorEmail || author?.email || '').toLowerCase(),
      createdById: author?.id ? Number(author.id) : null,
      createdAt: this.toIsoDate(ticket.createdAt),
      dueDate: this.toIsoDate(ticket.updatedAt),
      comments: comments.map((comment: any) => ({
        id: Number(comment.id),
        author: String(comment.author || 'Usuario'),
        authorId: comment.authorId ? Number(comment.authorId) : null,
        message: String(comment.message || ''),
        createdAt: String(comment.createdAt ? new Date(comment.createdAt).toLocaleString() : new Date().toLocaleString()),
      })),
      history: [
        {
          action: 'Ticket creado',
          changedBy: String(author?.username || author?.name || 'Sistema'),
          createdAt: ticket.createdAt ? new Date(ticket.createdAt).toLocaleString() : new Date().toLocaleString(),
        },
        ...comments.map((comment: any) => ({
          action: 'Comentario agregado',
          changedBy: String(comment.author || 'Usuario'),
          createdAt: String(comment.createdAt ? new Date(comment.createdAt).toLocaleString() : new Date().toLocaleString()),
        })),
      ],
    };
  }

  async loadAssignableUsers(groupId?: number): Promise<Array<{ label: string; value: number | null }>> {
    const [users, groups] = await Promise.all([
      this.getUsers(),
      this.getGroups(),
    ]);

    let filteredUsers = users;
    if (typeof groupId === 'number') {
      const selectedGroup = groups.find((group: any) => Number(group.id) === groupId);
      const memberEmails = new Set<string>((selectedGroup?.users || []).map((user: any) => String(user.email || '').toLowerCase()));
      filteredUsers = users.filter((user: any) => memberEmails.has(String(user.email || '').toLowerCase()));
    }

    return [
      { label: 'Sin asignar', value: null },
      ...filteredUsers.map((user: any) => ({
        label: user.username || user.name || user.email,
        value: Number(user.id),
      })),
    ];
  }

  private mapStatusFromDb(value: string | undefined): TicketView['status'] {
    switch ((value ?? '').toLowerCase()) {
      case 'en progreso':
        return 'En Progreso';
      case 'completado':
      case 'hecho':
        return 'Hecho';
      case 'cancelado':
      case 'bloqueado':
        return 'Bloqueado';
      case 'pendiente':
      default:
        return 'Pendiente';
    }
  }

  private mapPriorityFromDb(value: string | undefined): TicketView['priority'] {
    switch ((value ?? '').toLowerCase()) {
      case 'urgente':
        return 'Urgente';
      case 'alta':
        return 'Alta';
      case 'baja':
        return 'Baja';
      case 'normal':
      case 'media':
      default:
        return 'Media';
    }
  }

  private toIsoDate(value: string | null | undefined): string {
    if (!value) {
      return '';
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return value;
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return date.toISOString().split('T')[0];
  }

  private mapStatusToApi(value: TicketView['status']): string {
    switch (value) {
      case 'Hecho':
        return 'Completado';
      case 'Bloqueado':
        return 'Cancelado';
      case 'En Progreso':
        return 'En Progreso';
      case 'Pendiente':
      default:
        return 'Pendiente';
    }
  }

  private mapPriorityToApi(value: TicketView['priority']): string {
    switch (value) {
      case 'Media':
        return 'Normal';
      case 'Urgente':
        return 'Urgente';
      case 'Alta':
        return 'Alta';
      case 'Baja':
      default:
        return 'Baja';
    }
  }
}
