import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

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
  assignedToId: number | null;
  createdBy: string;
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

@Injectable({
  providedIn: 'root',
})
export class TicketDataService {
  constructor(private supabaseService: SupabaseService) {}

  async loadTickets(groupIds?: number[]): Promise<TicketView[]> {
    const [tickets, groups, users, estados, prioridades] = await Promise.all([
      this.supabaseService.getTickets(),
      this.supabaseService.getGrupos(),
      this.supabaseService.getUsuarios(),
      this.supabaseService.getEstados(),
      this.supabaseService.getPrioridades(),
    ]);

    const rawTickets = Array.isArray(groupIds) && groupIds.length > 0
      ? (tickets ?? []).filter((ticket: any) => groupIds.includes(ticket.grupo_id))
      : (tickets ?? []);

    const commentsByTicket = new Map<number, TicketCommentView[]>();
    await Promise.all(rawTickets.map(async (ticket: any) => {
      const comments = await this.supabaseService.getComentariosByTicket(ticket.id);
      commentsByTicket.set(ticket.id, this.mapComments(comments ?? [], users ?? []));
    }));

    const groupsById = new Map<number, any>((groups ?? []).map((group: any) => [group.id, group]));
    const usersById = new Map<number, any>((users ?? []).map((user: any) => [user.id, user]));
    const statesById = new Map<number, any>((estados ?? []).map((state: any) => [state.id, state]));
    const prioritiesById = new Map<number, any>((prioridades ?? []).map((priority: any) => [priority.id, priority]));

    return rawTickets
      .map((ticket: any) => this.mapTicket(ticket, groupsById, usersById, statesById, prioritiesById, commentsByTicket.get(ticket.id) ?? []))
      .sort((left, right) => right.id - left.id);
  }

  async createTicket(input: TicketSaveInput): Promise<TicketView> {
    const catalogs = await this.loadCatalogs();
    const created = await this.supabaseService.createTicket({
      grupo_id: input.groupId,
      titulo: input.title.trim(),
      descripcion: input.description.trim() || null,
      autor_id: input.authorId,
      asignado_id: input.assignedToId,
      estado_id: this.resolveStateId(input.status, catalogs.states),
      prioridad_id: this.resolvePriorityId(input.priority, catalogs.priorities),
      fecha_final: input.dueDate || null,
    });

    const createdId = created?.[0]?.id;
    if (!createdId) {
      throw new Error('No se pudo crear el ticket en la base de datos.');
    }

    return this.loadTicketById(createdId);
  }

  async updateTicket(input: TicketSaveInput): Promise<TicketView> {
    if (!input.ticketId) {
      throw new Error('Falta el id del ticket a actualizar.');
    }

    const catalogs = await this.loadCatalogs();
    await this.supabaseService.updateTicket(input.ticketId, {
      titulo: input.title.trim(),
      descripcion: input.description.trim() || null,
      asignado_id: input.assignedToId,
      estado_id: this.resolveStateId(input.status, catalogs.states),
      prioridad_id: this.resolvePriorityId(input.priority, catalogs.priorities),
      fecha_final: input.dueDate || null,
    });

    return this.loadTicketById(input.ticketId);
  }

  async addComment(ticketId: number, authorId: number, message: string): Promise<void> {
    await this.supabaseService.createComentario({
      ticket_id: ticketId,
      autor_id: authorId,
      contenido: message.trim(),
    });
  }

  async loadTicketById(ticketId: number): Promise<TicketView> {
    const tickets = await this.loadTickets();
    const target = tickets.find((ticket) => ticket.id === ticketId);
    if (!target) {
      throw new Error('No se pudo recargar el ticket solicitado.');
    }
    return target;
  }

  async loadAssignableUsers(groupId?: number): Promise<Array<{ label: string; value: number | null }>> {
    const [users, members] = await Promise.all([
      this.supabaseService.getUsuarios(),
      typeof groupId === 'number' ? this.supabaseService.getMiembrosByGrupo(groupId) : Promise.resolve(null),
    ]);

    const allowedIds = new Set<number>((members ?? []).map((member: any) => member.usuario_id as number));
    const filteredUsers = typeof groupId === 'number'
      ? (users ?? []).filter((user: any) => allowedIds.has(user.id))
      : (users ?? []);

    return [
      { label: 'Sin asignar', value: null },
      ...(filteredUsers.map((user: any) => ({
        label: user.username ?? user.nombre_completo ?? user.email,
        value: user.id,
      }))),
    ];
  }

  private async loadCatalogs(): Promise<{ states: any[]; priorities: any[] }> {
    const [states, priorities] = await Promise.all([
      this.supabaseService.getEstados(),
      this.supabaseService.getPrioridades(),
    ]);

    return {
      states: states ?? [],
      priorities: priorities ?? [],
    };
  }

  private mapTicket(
    ticket: any,
    groupsById: Map<number, any>,
    usersById: Map<number, any>,
    statesById: Map<number, any>,
    prioritiesById: Map<number, any>,
    comments: TicketCommentView[],
  ): TicketView {
    const group = groupsById.get(ticket.grupo_id);
    const author = usersById.get(ticket.autor_id);
    const assignee = usersById.get(ticket.asignado_id);
    const state = statesById.get(ticket.estado_id);
    const priority = prioritiesById.get(ticket.prioridad_id);

    const createdAt = this.toIsoDate(ticket.creado_en);
    const history: TicketHistoryEntryView[] = [
      {
        action: 'Ticket creado',
        changedBy: author?.username ?? author?.nombre_completo ?? 'Sistema',
        createdAt: ticket.creado_en ? new Date(ticket.creado_en).toLocaleString() : '',
      },
      ...comments.map((comment) => ({
        action: 'Comentario agregado',
        changedBy: comment.author,
        createdAt: comment.createdAt,
      })),
    ];

    return {
      id: ticket.id,
      groupId: ticket.grupo_id,
      groupName: group?.nombre ?? `Grupo ${ticket.grupo_id}`,
      title: ticket.titulo ?? '',
      description: ticket.descripcion ?? '',
      priority: this.mapPriorityFromDb(priority?.nombre),
      status: this.mapStatusFromDb(state?.nombre),
      assignedTo: assignee?.username ?? assignee?.nombre_completo ?? '',
      assignedToId: assignee?.id ?? null,
      createdBy: author?.username ?? author?.nombre_completo ?? '',
      createdById: author?.id ?? null,
      createdAt,
      dueDate: this.toIsoDate(ticket.fecha_final),
      comments,
      history,
    };
  }

  private mapComments(comments: any[], users: any[]): TicketCommentView[] {
    const usersById = new Map<number, any>(users.map((user: any) => [user.id, user]));
    return comments
      .map((comment: any) => ({
        id: comment.id,
        author: usersById.get(comment.autor_id)?.username ?? usersById.get(comment.autor_id)?.nombre_completo ?? 'Usuario',
        authorId: comment.autor_id ?? null,
        message: comment.contenido ?? '',
        createdAt: comment.creado_en ? new Date(comment.creado_en).toLocaleString() : '',
      }))
      .sort((left, right) => right.id - left.id);
  }

  private mapStatusFromDb(value: string | undefined): TicketView['status'] {
    switch ((value ?? '').toLowerCase()) {
      case 'en progreso':
        return 'En Progreso';
      case 'completado':
        return 'Hecho';
      case 'cancelado':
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
      default:
        return 'Media';
    }
  }

  private resolveStateId(status: TicketView['status'], states: any[]): number {
    const targetName = ({
      Pendiente: 'Pendiente',
      'En Progreso': 'En Progreso',
      Hecho: 'Completado',
      Bloqueado: 'Cancelado',
    } as const)[status];

    const match = states.find((state: any) => (state.nombre ?? '').toLowerCase() === targetName.toLowerCase());
    if (!match?.id) {
      throw new Error(`No existe el estado ${targetName} en la base de datos.`);
    }
    return match.id;
  }

  private resolvePriorityId(priority: TicketView['priority'], priorities: any[]): number {
    const targetName = ({
      Urgente: 'Urgente',
      Alta: 'Alta',
      Media: 'Normal',
      Baja: 'Baja',
    } as const)[priority];

    const match = priorities.find((item: any) => (item.nombre ?? '').toLowerCase() === targetName.toLowerCase());
    if (!match?.id) {
      throw new Error(`No existe la prioridad ${targetName} en la base de datos.`);
    }
    return match.id;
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
}