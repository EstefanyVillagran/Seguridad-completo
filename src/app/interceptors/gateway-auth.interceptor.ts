import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';
import { environment } from '../../environments/environment';

export const gatewayAuthInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getGatewayToken();

  const isGatewayRequest = req.url.startsWith(environment.apiGatewayUrl);
  const hasAuthHeader = req.headers.has('Authorization');

  if (!token || !isGatewayRequest || hasAuthHeader) {
    return next(req);
  }

  return next(req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`,
    },
  }));
};
