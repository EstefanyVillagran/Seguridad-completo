import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class TicketCreationService {
  private openCreateDialogSubject = new BehaviorSubject<boolean>(false);
  public openCreateDialog$: Observable<boolean> = this.openCreateDialogSubject.asObservable();

  constructor() {}

  triggerCreateDialog(): void {
    this.openCreateDialogSubject.next(true);
  }
}
