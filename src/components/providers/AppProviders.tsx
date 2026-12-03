import React, { ReactNode, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { AuthProvider } from '@/context/AuthContext';
import { BugProvider } from '@/context/BugContext';
import { NotificationProvider } from '@/context/NotificationContext';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { bindNotificationSoundUnlock } from '@/lib/notificationSound';

interface AppProvidersProps {
  children: ReactNode;
  queryClient: QueryClient;
}

// Providers that don't need router context.
// Why: ThemeProvider lives once in App.tsx — a nested copy made useTheme()
// disagree with html.dark and rendered black brand marks on dark UI.
export const CoreProviders = ({ children, queryClient }: AppProvidersProps) => {
  useEffect(() => {
    bindNotificationSoundUnlock();
  }, []);

  useEffect(() => {
    const onLogout = () => {
      queryClient.clear();
    };
    window.addEventListener('bugricer:auth-logout', onLogout);
    return () => window.removeEventListener('bugricer:auth-logout', onLogout);
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipPrimitive.Provider>
        <Toaster />
        <Sonner />
        {children}
      </TooltipPrimitive.Provider>
    </QueryClientProvider>
  );
};

// Providers that need router context
export const RouterProviders = ({ children }: { children: ReactNode }) => {
  return (
    <AuthProvider>
      <BugProvider>
        <NotificationProvider>
          {children}
        </NotificationProvider>
      </BugProvider>
    </AuthProvider>
  );
};

// Legacy export for backward compatibility
const AppProviders = ({ children, queryClient }: AppProvidersProps) => {
  return (
    <CoreProviders queryClient={queryClient}>
      <RouterProviders>
        {children}
      </RouterProviders>
    </CoreProviders>
  );
};

export default AppProviders;
