import { useState } from 'react'

import { ConfirmAction, DataTable, SearchBar } from '@/components/admin/shared'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Select } from '@/components/ui/input'
import { useAccount } from '@/lib/account/account-context'
import { del, patch } from '@/lib/api/client'
import type { BorewellDto, UserDto } from '@/lib/api/mappers'
import { usePaged } from '@/lib/api/use-paged'
import { formatDate, formatDateTime } from '@/lib/format'

/* -------------------------------- Users -------------------------------- */

type AdminUser = UserDto & { borewell_count: number }

export function UsersTab() {
  const { user: me } = useAccount()
  const [search, setSearch] = useState('')
  const list = usePaged<AdminUser>(`/api/admin/users${search ? `?q=${encodeURIComponent(search)}` : ''}`)

  return (
    <div className="grid gap-4">
      <SearchBar placeholder="Search by name or email" onSearch={setSearch} />
      <DataTable
        label="Users"
        list={list}
        rowKey={(row) => row.id}
        emptyTitle={search ? 'No users match that search' : 'No users yet'}
        columns={[
          {
            header: 'User',
            cell: (row) => (
              <>
                <p className="font-medium text-foreground">{row.full_name}</p>
                <p className="text-[0.8125rem] break-all text-muted-foreground">{row.email}</p>
              </>
            ),
          },
          {
            header: 'Role',
            cell: (row) => <Badge variant={row.role === 'admin' ? 'info' : 'neutral'}>{row.role === 'admin' ? 'Admin' : 'Farmer'}</Badge>,
          },
          {
            header: 'Status',
            cell: (row) => <Badge variant={row.is_active ? 'success' : 'danger'}>{row.is_active ? 'Active' : 'Deactivated'}</Badge>,
          },
          { header: 'Borewells', cell: (row) => <span className="numeric">{row.borewell_count}</span> },
          { header: 'Joined', cell: (row) => <span className="whitespace-nowrap">{formatDate(row.created_at.slice(0, 10))}</span> },
          {
            header: 'Last login',
            cell: (row) => <span className="whitespace-nowrap">{row.last_login_at ? formatDateTime(row.last_login_at) : 'Never'}</span>,
          },
          {
            header: 'Actions',
            cell: (row) =>
              row.id === me?.id ? (
                <span className="text-[0.8125rem] text-muted-foreground">This is you</span>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <ConfirmAction
                    label={row.is_active ? 'Deactivate' : 'Activate'}
                    title={row.is_active ? `Deactivate ${row.full_name}?` : `Activate ${row.full_name}?`}
                    description={
                      row.is_active
                        ? 'They are signed out everywhere at once and cannot sign in until the account is activated again. Their records are kept.'
                        : 'They will be able to sign in again.'
                    }
                    confirmLabel={row.is_active ? 'Deactivate account' : 'Activate account'}
                    doneMessage={row.is_active ? `${row.full_name} deactivated` : `${row.full_name} activated`}
                    destructive={row.is_active}
                    action={() => patch(`/api/admin/users/${row.id}`, { is_active: !row.is_active })}
                    onDone={list.reload}
                  />
                  <ConfirmAction
                    label={row.role === 'admin' ? 'Make farmer' : 'Make admin'}
                    title={row.role === 'admin' ? `Remove admin rights from ${row.full_name}?` : `Make ${row.full_name} an admin?`}
                    description={
                      row.role === 'admin'
                        ? 'They keep their own account but lose access to administration.'
                        : 'Admins can see every user and borewell record, deactivate accounts and load geological data.'
                    }
                    confirmLabel={row.role === 'admin' ? 'Remove admin rights' : 'Make admin'}
                    doneMessage={row.role === 'admin' ? `${row.full_name} is no longer an admin` : `${row.full_name} is now an admin`}
                    action={() => patch(`/api/admin/users/${row.id}`, { role: row.role === 'admin' ? 'farmer' : 'admin' })}
                    onDone={list.reload}
                  />
                </div>
              ),
          },
        ]}
      />
    </div>
  )
}

/* ------------------------------ Borewells ------------------------------ */

type AdminBorewell = BorewellDto & { owner: { id: string; email: string; full_name: string } }

export function BorewellsTab() {
  const [search, setSearch] = useState('')
  const list = usePaged<AdminBorewell>(`/api/admin/borewells${search ? `?q=${encodeURIComponent(search)}` : ''}`)

  return (
    <div className="grid gap-4">
      <SearchBar placeholder="Search by name, code or owner email" onSearch={setSearch} />
      <DataTable
        label="Borewell records"
        list={list}
        rowKey={(row) => row.id}
        emptyTitle={search ? 'No borewells match that search' : 'No borewells registered yet'}
        columns={[
          {
            header: 'Borewell',
            cell: (row) => (
              <>
                <p className="font-medium text-foreground">
                  <span className="numeric">{row.code}</span> · {row.name}
                </p>
                <p className="text-[0.8125rem] text-muted-foreground">{row.location_description}</p>
              </>
            ),
          },
          {
            header: 'Owner',
            cell: (row) => (
              <>
                <p className="text-foreground">{row.owner.full_name}</p>
                <p className="text-[0.8125rem] break-all text-muted-foreground">{row.owner.email}</p>
              </>
            ),
          },
          { header: 'Condition', cell: (row) => <StatusBadge status={row.status} /> },
          { header: 'Depth', cell: (row) => <span className="numeric whitespace-nowrap">{row.drilling_depth_m} m</span> },
          { header: 'Readings', cell: (row) => <span className="numeric">{row.reading_count}</span> },
          {
            header: 'Last measured',
            cell: (row) =>
              row.latest_measured ? (
                <span className="numeric whitespace-nowrap">
                  {row.latest_measured.depth_m} m · {formatDate(row.latest_measured.recorded_on)}
                </span>
              ) : (
                <span className="text-muted-foreground">Never</span>
              ),
          },
          {
            header: 'Actions',
            cell: (row) => (
              <ConfirmAction
                label="Delete"
                title={`Delete ${row.code}, ${row.name}?`}
                description={`This removes the borewell, all ${row.reading_count} of its readings and its alerts from ${row.owner.full_name}'s account. It cannot be undone.`}
                confirmLabel="Delete borewell"
                doneMessage={`${row.code} deleted`}
                destructive
                action={() => del(`/api/admin/borewells/${row.id}`)}
                onDone={list.reload}
              />
            ),
          },
        ]}
      />
      <p className="text-[0.8125rem] text-muted-foreground">Viewing and deleting these records is written to the audit log.</p>
    </div>
  )
}

/* ----------------------------- Predictions ----------------------------- */

interface AdminPrediction {
  id: string
  kind: 'potential' | 'depth' | 'failure_risk'
  latitude: number
  longitude: number
  status: 'ok' | 'insufficient_data'
  summary: string | null
  model_name: string
  model_version: string
  demonstration_only: boolean
  created_at: string
  user_email: string | null
}

const kindWords = { potential: 'Groundwater potential', depth: 'Drilling depth', failure_risk: 'Failure risk' }

export function PredictionsTab() {
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState('')
  const filters = [kind && `kind=${kind}`, status && `status=${status}`].filter(Boolean).join('&')
  const list = usePaged<AdminPrediction>(`/api/admin/predictions${filters ? `?${filters}` : ''}`)

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-3">
        <Select aria-label="Kind of prediction" value={kind} onChange={(event) => setKind(event.target.value)} className="w-auto min-w-52">
          <option value="">All kinds</option>
          <option value="potential">Groundwater potential</option>
          <option value="depth">Drilling depth</option>
          <option value="failure_risk">Failure risk</option>
        </Select>
        <Select aria-label="Outcome" value={status} onChange={(event) => setStatus(event.target.value)} className="w-auto min-w-52">
          <option value="">All outcomes</option>
          <option value="ok">Answered</option>
          <option value="insufficient_data">Declined: insufficient data</option>
        </Select>
      </div>
      <DataTable
        label="Prediction history"
        list={list}
        rowKey={(row) => row.id}
        emptyTitle="No predictions match"
        emptyDescription="Predictions appear here when users analyse a location."
        columns={[
          { header: 'When', cell: (row) => <span className="whitespace-nowrap">{formatDateTime(row.created_at)}</span> },
          { header: 'User', cell: (row) => <span className="break-all">{row.user_email ?? 'Deleted account'}</span> },
          { header: 'Kind', cell: (row) => <span className="whitespace-nowrap">{kindWords[row.kind]}</span> },
          {
            header: 'Location',
            cell: (row) => (
              <span className="numeric whitespace-nowrap">
                {row.latitude.toFixed(4)}, {row.longitude.toFixed(4)}
              </span>
            ),
          },
          {
            header: 'Outcome',
            cell: (row) => (
              <div className="flex flex-wrap gap-1.5">
                <Badge variant={row.status === 'ok' ? 'success' : 'neutral'}>{row.status === 'ok' ? 'Answered' : 'Declined'}</Badge>
                {row.demonstration_only ? <Badge variant="warning">Demonstration</Badge> : null}
              </div>
            ),
          },
          { header: 'Result', className: 'min-w-64', cell: (row) => <span className="text-muted-foreground">{row.summary ?? ''}</span> },
          { header: 'Model', cell: (row) => <span className="numeric text-[0.8125rem] break-all text-muted-foreground">{row.model_version}</span> },
        ]}
      />
    </div>
  )
}

/* ------------------------------ Audit log ------------------------------ */

interface AuditEntry {
  id: number
  at: string
  actor_email: string | null
  action: string
  entity_type: string | null
  entity_id: string | null
  detail: Record<string, unknown> | null
}

export function AuditTab() {
  const [search, setSearch] = useState('')
  const list = usePaged<AuditEntry>(`/api/admin/audit-logs${search ? `?action=${encodeURIComponent(search)}` : ''}`, 30)

  return (
    <div className="grid gap-4">
      <SearchBar placeholder="Filter by action, e.g. auth.login" onSearch={setSearch} />
      <DataTable
        label="Audit log"
        list={list}
        rowKey={(row) => row.id}
        emptyTitle="No entries match"
        columns={[
          { header: 'When', cell: (row) => <span className="whitespace-nowrap">{formatDateTime(row.at)}</span> },
          { header: 'Who', cell: (row) => <span className="break-all">{row.actor_email ?? 'Not signed in'}</span> },
          { header: 'Action', cell: (row) => <span className="numeric whitespace-nowrap text-foreground">{row.action}</span> },
          {
            header: 'Detail',
            className: 'min-w-56',
            cell: (row) => (
              <span className="numeric text-[0.8125rem] break-all text-muted-foreground">
                {row.detail && Object.keys(row.detail).length ? JSON.stringify(row.detail) : ''}
              </span>
            ),
          },
        ]}
      />
    </div>
  )
}
