import { useState } from 'react'
import { Page, PageHeader, Segmented } from '../../ui/kit'
import { HistoryTab } from './HistoryTab'
import { StatsTab } from './StatsTab'
import { TasteTab } from './TasteTab'

type TasteView = 'geschmack' | 'verlauf' | 'stats'

export default function TastePage() {
  const [tab, setTab] = useState<TasteView>('geschmack')

  return (
    <Page>
      <PageHeader eyebrow="Was dir schmeckt" title="Geschmack & Verlauf" />

      <Segmented<TasteView>
        value={tab}
        onChange={setTab}
        className="mb-5"
        options={[
          { value: 'geschmack', label: 'Geschmack' },
          { value: 'verlauf', label: 'Verlauf' },
          { value: 'stats', label: 'Stats' },
        ]}
      />

      {tab === 'geschmack' && <TasteTab />}
      {tab === 'verlauf' && <HistoryTab />}
      {tab === 'stats' && <StatsTab />}
    </Page>
  )
}
