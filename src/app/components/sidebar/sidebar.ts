import { Component, OnInit } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PermissionsService } from '../../services/permissions-state.service';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { PERMISSIONS_CATALOG } from '../../models/permissions.model';
import { CommonModule } from '@angular/common';
import { GroupService, Group } from '../../services/group.service';
import { TooltipModule } from 'primeng/tooltip';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [ButtonModule, RouterModule, HasPermissionDirective, CommonModule, TooltipModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar implements OnInit {
  permissions = PERMISSIONS_CATALOG;
  selectedGroup: Group | null = null;
  currentUsername = 'Usuario Demo';

  constructor(
    private auth: AuthService,
    private router: Router,
    private permissionsService: PermissionsService,
    private groupService: GroupService
  ) {}

  ngOnInit(): void {
    this.permissionsService.getCurrentUser().subscribe((user) => {
      if (user?.username) {
        this.currentUsername = user.username;
      }
    });

    this.groupService.selectedGroup$.subscribe((group) => {
      this.selectedGroup = group;
    });
  }

  logout() {
    this.auth.logout();
    this.permissionsService.clearPermissions();
    this.groupService.clearSelectedGroup();
    this.router.navigate(['/']);
  }

  goToHome() {
    this.groupService.clearSelectedGroup();
    this.router.navigate(['/home']);
  }
}

