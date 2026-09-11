import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';

import './App.css';
import { AuthProvider } from '@/context/AuthProvider';
import { SettingsProvider } from '@/context/settings-context';
import { Toaster } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { router } from '@/routes';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <SettingsProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
        <Toaster />
      </SettingsProvider>
    </AuthProvider>
  </StrictMode>,
);
