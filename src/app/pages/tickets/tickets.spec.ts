import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Ticket } from './tickets';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { PERMISSIONS_CATALOG } from '../../models/permissions.model';



describe('Ticket', () => {
  let component: Ticket;
  let fixture: ComponentFixture<Ticket>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Ticket]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Ticket);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
