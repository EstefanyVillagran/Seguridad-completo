import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface Group {
  id: number;
  name: string;
  description: string;
  llmModel: string;
  color: string;
}

@Injectable({
  providedIn: 'root'
})
export class GroupService {
  private readonly groups: Group[] = [
    { id: 1, name: 'Equipo Dev', description: 'Equipo de desarrollo', llmModel: 'GPT-4', color: '#2563eb' },
    { id: 2, name: 'Soporte', description: 'Equipo de soporte tecnico', llmModel: 'Claude', color: '#16a34a' },
    { id: 3, name: 'UX', description: 'Equipo de experiencia de usuario', llmModel: 'Gemini', color: '#dc2626' }
  ];
  private selectedGroupSubject = new BehaviorSubject<Group | null>(null);
  public selectedGroup$: Observable<Group | null> = this.selectedGroupSubject.asObservable();

  getGroupsForCurrentUser(): Group[] {
    return [...this.groups];
  }

  setSelectedGroup(group: Group) {
    this.selectedGroupSubject.next(group);
  }

  getSelectedGroup(): Group | null {
    return this.selectedGroupSubject.value;
  }

  clearSelectedGroup(): void {
    this.selectedGroupSubject.next(null);
  }
}