import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ScanLine } from 'lucide-react'
import { db } from '../../db/db'
import { Page, PageHeader, Segmented } from '../../ui/kit'
import { DealsTab } from './DealsTab'
import { PantryTab } from './PantryTab'
import { Scanner } from './Scanner'
import { ShelfTab } from './ShelfTab'
import { ShoppingTab } from './ShoppingTab'

type Tab = 'vorrat' | 'regal' | 'einkauf' | 'angebote'

const VALID_TABS: Tab[] = ['vorrat', 'regal', 'einkauf', 'angebote']

function parseTab(raw: string | null): Tab {
  return raw && VALID_TABS.includes(raw as Tab) ? (raw as Tab) : 'vorrat'
}

export default function PantryPage() {
  const [params, setParams] = useSearchParams()
  const paramTab = params.get('tab')
  const [tab, setTab] = useState<Tab>(() => parseTab(paramTab))
  const [scannerOpen, setScannerOpen] = useState(false)

  useEffect(() => {
    if (paramTab) setTab(parseTab(paramTab))
  }, [paramTab])

  const openShoppingCount = useLiveQuery(
    async () => (await db.shopping.toArray()).filter((s) => !s.done).length,
    [],
    0,
  )

  function handleTabChange(next: Tab) {
    setTab(next)
    setParams({ tab: next }, { replace: true })
  }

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
        onChange={handleTabChange}
        className="[&>button]:px-1 [&>button]:text-[13px]"
        options={[
          { value: 'vorrat', label: 'Vorrat' },
          { value: 'regal', label: 'Regal' },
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
          { value: 'angebote', label: 'Angebote' },
        ]}
      />

      {tab === 'vorrat' && <PantryTab onOpenScanner={() => setScannerOpen(true)} />}
      {tab === 'regal' && <ShelfTab />}
      {tab === 'einkauf' && <ShoppingTab />}
      {tab === 'angebote' && <DealsTab />}

      <Scanner open={scannerOpen} onClose={() => setScannerOpen(false)} />
    </Page>
  )
}
