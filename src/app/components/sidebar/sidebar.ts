import { Component, OnInit } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PermissionsService } from '../../services/permissions-state.service';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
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
  selectedGroup: Group | null = null;
  currentUsername = 'Usuario Demo';
  currentPermissions: string[] = [];
  hasGroupOrUserAccess = false;
  hasQuickAccess = false;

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

      this.groupService.ensureSelectedGroupForCurrentUser();
    });

    this.groupService.selectedGroup$.subscribe((group) => {
      this.selectedGroup = group;
      this.updateSectionAccess();
    });

    this.permissionsService.getPermissions().subscribe((perms) => {
      this.currentPermissions = perms;
      this.updateSectionAccess();
    });
  }

  get canEditSelectedGroup(): boolean {
    if (!this.selectedGroup) {
      return false;
    }

    return this.currentPermissions.includes('group:edit')
      || this.currentPermissions.includes(`group:edit:${this.selectedGroup.id}`);
  }

  private updateSectionAccess(): void {
    this.hasGroupOrUserAccess = this.canEditSelectedGroup || this.currentPermissions.includes('user:view');
    this.hasQuickAccess = this.currentPermissions.includes('group:view') || this.currentPermissions.includes('user:view');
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

