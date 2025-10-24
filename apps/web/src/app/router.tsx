import { Navigate, createBrowserRouter } from 'react-router-dom'

import { ProtectedRoute } from '@/app/components/protected-route'
import { AppLayout } from '@/app/layouts/app-layout'
import { DashboardPage } from '@/pages/dashboard/dashboard-page'
import { LeadsPage } from '@/pages/leads/leads-page'
import { DealsPage } from '@/pages/deals/deals-page'
import { ServicesPage } from '@/pages/services/services-page'
import { ContractsPage } from '@/pages/contracts/contracts-page'
import { ContractsTrackingPage } from '@/pages/contracts/contracts-tracking-page'
import { TeamPage } from '@/pages/team/team-page'
import { InstancesPage } from '@/pages/instances/instances-page'
import { AIsPage } from '@/pages/ais/ais-page'
import { MassDispatchPage } from '@/pages/mass-dispatch/mass-dispatch-page'
import { MetricsPage } from '@/pages/metrics/metrics-page'
import { ObjectionsPage } from '@/pages/objections/objections-page'
import { CpfPage } from '@/pages/cpf'
import { LoginPage } from '@/pages/auth/login-page'
import { ForbiddenPage } from '@/pages/auth/forbidden-page'

export const router = createBrowserRouter([
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      {
        index: true,
        element: <DashboardPage />,
      },
      {
        path: 'contracts/tracking',
        element: <ContractsTrackingPage />,
      },
      {
        path: 'leads',
        element: <LeadsPage />,
      },
      {
        path: 'deals',
        element: <DealsPage />,
      },
      {
        path: 'services',
        element: (
          <ProtectedRoute allowRoles={['admin']}>
            <ServicesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'contracts/templates',
        element: (
          <ProtectedRoute allowRoles={['admin']}>
            <ContractsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'team',
        element: (
          <ProtectedRoute allowRoles={['admin']}>
            <TeamPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'instances',
        element: (
          <ProtectedRoute allowRoles={['admin']}>
            <InstancesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'ais',
        element: (
          <ProtectedRoute allowRoles={['admin']}>
            <AIsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'mass-dispatch',
        element: <MassDispatchPage />,
      },
      {
        path: 'cpf',
        element: <CpfPage />,
      },
      {
        path: 'objections',
        element: <ObjectionsPage />,
      },
      {
        path: 'metrics',
        element: (
          <ProtectedRoute allowRoles={['admin']}>
            <MetricsPage />
          </ProtectedRoute>
        ),
      },
    ],
  },
  {
    path: '/auth/login',
    element: <LoginPage />,
  },
  {
    path: '/auth/forbidden',
    element: <ForbiddenPage />,
  },
  {
    path: '*',
    element: <Navigate to="/" replace />,
  },
])
