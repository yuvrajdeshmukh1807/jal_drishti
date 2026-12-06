import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import '@fontsource-variable/noto-sans-devanagari'
import './styles/globals.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'

import { router } from '@/app/router'
import { ToastProvider } from '@/components/ui/toast'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AccountProvider } from '@/lib/account/account-provider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AccountProvider>
      <TooltipProvider delayDuration={300}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </TooltipProvider>
    </AccountProvider>
  </StrictMode>,
)
