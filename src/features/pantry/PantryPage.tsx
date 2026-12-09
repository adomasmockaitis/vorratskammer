import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ScanLine } from 'lucide-react'
import { db } from '../../db/db'
import { Page, PageHeader, Segmented } from '../../ui/kit'
import { PantryTab } from './PantryTab'
import { Scanner } from './Scanner'
import { ShelfTab } from './ShelfTab'
import { ShoppingTab } from './ShoppingTab'

type Tab = 'vorrat' | 'regal' | 'einkauf'

export default function PantryPage() {
  const [tab, setTab] = useState<Tab>('vorrat')
  const [scannerOpen, setScannerOpen] = useState(false)

  const openShoppingCount = useLiveQuery(
    async () => (await db.shopping.toArray()).filter((s) => !s.done).length,
    [],
    0,
  )

  return (
    <Page>
      <PageHeader
        eyebrow="Was du da hast"
        title="Vorrat"
        right={
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            aria-label="Scanner öffnen"
            className="tap grid size-12 shrink-0 place-items-center rounded-full bg-terra text-white shadow-[0_6px_20px_-8px_var(--vk-terra)]"
          >
            <ScanLine className="size-5" />
          </button>
        }
      />

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'vorrat', label: 'Vorrat' },
          { value: 'regal', label: 'Gewürzregal' },
          {
            value: 'einkauf',
            label: (
              <span className="inline-flex items-center gap-1.5">
                Einkauf
                {openShoppingCount > 0 && (
                  <span className="num rounded-full bg-sage-soft px-1.5 py-0.5 text-[11px] font-bold text-sage">
                    {openShoppingCount}
                  </span>
                )}
              </span>
            ),
          },
        ]}
      />

      {tab === 'vorrat' && <PantryTab onOpenScanner={() => setScannerOpen(true)} />}
      {tab === 'regal' && <ShelfTab />}
      {tab === 'einkauf' && <ShoppingTab />}

      <Scanner open={scannerOpen} onClose={() => setScannerOpen(false)} />
    </Page>
  )
}
