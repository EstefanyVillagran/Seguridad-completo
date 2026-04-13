import { Component, OnInit } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { PermissionsService } from '../../services/permissions-state.service';
import { CommonModule } from '@angular/common';
import { GroupService, Group } from '../../services/group.service';
import { PanelMenuModule } from 'primeng/panelmenu';
import { MenuItem } from 'primeng/api';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [ButtonModule, RouterModule, CommonModule, PanelMenuModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar implements OnInit {
  selectedGroup: Group | null = null;
  currentUsername = 'Usuario Demo';
  currentPermissions: string[] = [];
  menuItems: MenuItem[] = [];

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
      this.buildMenuItems();
    });

    this.permissionsService.getPermissions().subscribe((perms) => {
      this.currentPermissions = perms;
      this.buildMenuItems();
    });

    this.buildMenuItems();
  }

  get canEditSelectedGroup(): boolean {
    if (!this.selectedGroup) {
      return false;
    }

    return this.currentPermissions.includes('group:edit')
      || this.currentPermissions.includes(`group:edit:${this.selectedGroup.id}`);
  }

  private buildMenuItems(): void {
    const principalItems: MenuItem[] = [
      {
        label: 'Dashboard',
        icon: 'pi pi-home',
        command: () => this.goToHome(),
      },
    ];

    const adminItems: MenuItem[] = [
      {
        label: 'Config. Grupo',
        icon: 'pi pi-sliders-h',
        command: () => this.router.navigate(['/groups']),
        visible: this.canEditSelectedGroup,
      },
      {
        label: 'Usuarios',
        icon: 'pi pi-users',
        command: () => this.router.navigate(['/users']),
        visible: this.currentPermissions.includes('user:view') || this.currentPermissions.includes('user:manage'),
      },
    ].filter((item) => item.visible !== false);

    const profileItems: MenuItem[] = [
      {
        label: 'Mi Perfil',
        icon: 'pi pi-user',
        command: () => this.router.navigate(['/profile']),
      },
    ];

    const sections: MenuItem[] = [
      {
        label: 'Principal',
        items: principalItems.filter((item) => item.visible !== false),
      },
      {
        label: 'Perfil',
        items: profileItems,
      },
    ];

    if (adminItems.length > 0) {
      sections.splice(1, 0, {
        label: 'Admin',
        items: adminItems,
      });
    }

    this.menuItems = sections;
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

