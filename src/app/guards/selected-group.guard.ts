import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { GroupService } from '../services/group.service';

export const selectedGroupGuard: CanActivateFn = () => {
  const groupService = inject(GroupService);
  const router = inject(Router);

  const selected = groupService.getSelectedGroup();
  if (selected) {
    return true;
  }

  router.navigate(['/home']);
  return false;
};
