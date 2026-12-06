import { AuditTab, BorewellsTab, PredictionsTab, UsersTab } from '@/components/admin/records'
import { DataSourcesTab, ModelsTab, OverviewTab } from '@/components/admin/system'
import { PageHeader } from '@/components/layout/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

const tabs = [
  { value: 'overview', label: 'Overview', content: OverviewTab },
  { value: 'users', label: 'Users', content: UsersTab },
  { value: 'borewells', label: 'Borewell records', content: BorewellsTab },
  { value: 'predictions', label: 'Prediction history', content: PredictionsTab },
  { value: 'models', label: 'Model performance', content: ModelsTab },
  { value: 'sources', label: 'Data sources', content: DataSourcesTab },
  { value: 'audit', label: 'Audit log', content: AuditTab },
]

/**
 * Administration. The route is shown only to admins, and the server checks
 * the role again on every request, so hiding the page is not what protects it.
 */
export default function AdminPage() {
  return (
    <div className="grid gap-6">
      <PageHeader title="Administration" description="Users, borewell records, predictions, models and the data behind them." />
      <Tabs defaultValue="overview" className="min-w-0">
        <TabsList aria-label="Administration">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* Radix mounts only the open tab, so each tab fetches when it is first opened. */}
        {tabs.map((tab) => (
          <TabsContent key={tab.value} value={tab.value}>
            <tab.content />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
