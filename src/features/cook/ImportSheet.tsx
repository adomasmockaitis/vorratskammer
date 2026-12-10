import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Film, ImagePlus, Info, Link as LinkIcon, Trash2, Upload, X } from 'lucide-react'
import { importRecipe, isYoutubeUrl, type ImportInput } from '../../ai/tasks'
import { db } from '../../db/db'
import { Button, Card, Segmented, Sheet, aiErrorText, cx, inputClass, toast } from '../../ui/kit'
import { storeRawRecipes } from './recipeService'

export interface ImportSheetProps {
  open: boolean
  onClose: () => void
}

type ImportTab = 'link' | 'media' | 'text'

const MAX_VIDEO_BYTES = 19 * 1024 * 1024
const MAX_IMAGES = 6

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

export function ImportSheet({ open, onClose }: ImportSheetProps) {
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)

  const [tab, setTab] = useState<ImportTab>('link')
  const [url, setUrl] = useState('')
  const [video, setVideo] = useState<File | null>(null)
  const [videoPreview, setVideoPreview] = useState<string | null>(null)
  const [images, setImages] = useState<File[]>([])
  const [imagePreviews, setImagePreviews] = useState<string[]>([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setTab('link')
    setUrl('')
    setVideo(null)
    setImages([])
    setText('')
    setLoading(false)
  }, [open])

  useEffect(() => {
    if (!video) {
      setVideoPreview(null)
      return
    }
    const objectUrl = URL.createObjectURL(video)
    setVideoPreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [video])

  useEffect(() => {
    if (!images.length) {
      setImagePreviews([])
      return
    }
    const urls = images.map((img) => URL.createObjectURL(img))
    setImagePreviews(urls)
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [images])

  const trimmedUrl = url.trim()
  const isYt = isYoutubeUrl(trimmedUrl)
  const looksLikeOtherUrl =
    Boolean(trimmedUrl) &&
    !isYt &&
    (trimmedUrl.includes('.') || /^https?:\/\//i.test(trimmedUrl))

  const videoTooLarge = Boolean(video && video.size > MAX_VIDEO_BYTES)

  const canSubmit =
    !loading &&
    ((tab === 'link' && isYt) ||
      (tab === 'media' && (Boolean(video) || images.length > 0) && !videoTooLarge) ||
      (tab === 'text' && text.trim().length > 0))

  const handleFilesSelected = (files: FileList | null) => {
    if (!files || !files.length) return
    let pickedVideo: File | null = null
    const pickedImages: File[] = []

    for (const file of Array.from(files)) {
      if (file.type.startsWith('video/')) {
        if (!pickedVideo) pickedVideo = file
      } else if (file.type.startsWith('image/')) {
        pickedImages.push(file)
      }
    }

    if (pickedVideo) {
      setVideo(pickedVideo)
    }

    if (pickedImages.length > 0) {
      setImages((prev) => {
        const available = MAX_IMAGES - prev.length
        if (available <= 0) {
          toast(`Maximal ${MAX_IMAGES} Bilder möglich`, 'info')
          return prev
        }
        if (pickedImages.length > available) {
          toast(`Maximal ${MAX_IMAGES} Bilder möglich`, 'info')
        }
        return [...prev, ...pickedImages.slice(0, available)]
      })
    }
  }

  const handleImport = async () => {
    if (!canSubmit) return
    setLoading(true)
    try {
      const [pantryRows, shelfRows] = await Promise.all([db.pantry.toArray(), db.shelf.toArray()])
      const pantryNames = pantryRows.map((p) => p.name)
      const shelfNames = shelfRows.filter((s) => s.status !== 'leer').map((s) => s.name)

      const youtubeUrl = tab === 'link' ? normalizeUrl(trimmedUrl) : undefined
      const input: ImportInput =
        tab === 'link'
          ? { youtubeUrl }
          : tab === 'media'
            ? {
                video: video ?? undefined,
                images: images.length > 0 ? images : undefined,
              }
            : { text: text.trim() }

      const { recipe, model } = await importRecipe(input, pantryNames, shelfNames)
      const [id] = await storeRawRecipes([recipe], {
        mode: 'import',
        model,
        status: 'gespeichert',
        extra: () => (youtubeUrl ? { sourceUrl: youtubeUrl } : {}),
      })

      toast('Im Kochbuch gespeichert')
      onClose()
      if (id != null) navigate(`/kochen/rezept/${id}`)
    } catch (e) {
      toast(aiErrorText(e), 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!loading) onClose()
      }}
      title="Rezept importieren"
      footer={
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          loading={loading}
          disabled={!canSubmit}
          icon={<Upload className="size-5" />}
          onClick={handleImport}
        >
          {loading ? 'Schau mir das Rezept an …' : 'Rezept importieren'}
        </Button>
      }
    >
      <div className="space-y-4 pt-2">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'link', label: 'Link' },
            { value: 'media', label: 'Video/Bilder' },
            { value: 'text', label: 'Text' },
          ]}
        />

        {loading && (
          <div className="animate-fade rounded-2xl border border-terra/25 bg-terra-soft/60 px-4 py-3 text-center text-[14px] font-semibold text-terra">
            Schau mir das Rezept an …
          </div>
        )}

        {tab === 'link' && (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">
                Rezept- oder YouTube-Link
              </span>
              <div className="relative">
                <LinkIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-3" />
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://youtube.com/watch?v=…"
                  disabled={loading}
                  className={cx(inputClass, 'pl-10')}
                />
              </div>
            </label>

            {trimmedUrl && isYt && (
              <div className="flex items-center gap-2 rounded-2xl bg-sage-soft/70 px-3.5 py-2.5 text-[13px] font-medium text-sage">
                <Info className="size-4 shrink-0" />
                <span>YouTube-Link erkannt – die KI schaut sich das Video direkt an.</span>
              </div>
            )}

            {looksLikeOtherUrl && (
              <Card className="border-amber/30 bg-amber-soft/40 p-4">
                <p className="text-[13px] leading-relaxed font-medium text-ink">
                  Das kann ich nicht direkt öffnen – lad das Video oder Screenshots hoch, oder kopier den Rezepttext rein
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={() => setTab('media')}
                  >
                    Video/Bilder hochladen
                  </Button>
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={() => setTab('text')}
                  >
                    Rezepttext einfügen
                  </Button>
                </div>
              </Card>
            )}
          </div>
        )}

        {tab === 'media' && (
          <div className="space-y-4">
            <input
              ref={fileRef}
              type="file"
              accept="video/*,image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files)
                e.target.value = ''
              }}
            />

            <button
              type="button"
              disabled={loading}
              onClick={() => fileRef.current?.click()}
              className="tap flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line bg-card px-4 py-5 text-center"
            >
              <div className="grid size-10 place-items-center rounded-full bg-terra-soft text-terra">
                <ImagePlus className="size-5" />
              </div>
              <span className="text-[14px] font-semibold text-ink">
                Video oder Screenshots auswählen
              </span>
              <span className="text-[12px] text-ink-3">
                1 Video (max. 19 MB) und/oder bis zu {MAX_IMAGES} Bilder
              </span>
            </button>

            {video && videoPreview && (
              <div className="space-y-2 rounded-2xl border border-line bg-card p-3">
                <video
                  src={videoPreview}
                  controls
                  muted
                  playsInline
                  className="max-h-44 w-full rounded-xl bg-black/10 object-contain"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-[13px]">
                    <Film className="size-4 shrink-0 text-terra" />
                    <span className="truncate font-semibold text-ink">{video.name}</span>
                    <span className="num shrink-0 font-semibold text-ink-3">
                      {formatMb(video.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Video entfernen"
                    onClick={() => setVideo(null)}
                    disabled={loading}
                    className="tap grid size-8 shrink-0 place-items-center rounded-full bg-card-2 text-ink-2"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                {videoTooLarge && (
                  <p className="text-[12px] font-semibold text-berry">
                    Das Video ist zu groß (max. 19 MB). Kürz es oder nimm Screenshots.
                  </p>
                )}
              </div>
            )}

            {imagePreviews.length > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between text-[12px] font-semibold text-ink-3">
                  <span>Screenshots / Fotos</span>
                  <span className="num">
                    {images.length}/{MAX_IMAGES} Bilder
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {imagePreviews.map((src, idx) => (
                    <div
                      key={`${src}-${idx}`}
                      className="relative overflow-hidden rounded-xl border border-line bg-card"
                    >
                      <img
                        src={src}
                        alt={`Auswahl ${idx + 1}`}
                        className="h-24 w-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`Bild ${idx + 1} entfernen`}
                        disabled={loading}
                        onClick={() =>
                          setImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="tap absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-ink/80 text-white"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'text' && (
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">
              Rezepttext
            </span>
            <textarea
              rows={7}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={loading}
              placeholder="Zutaten und Zubereitung hier einfügen …"
              className="w-full resize-none rounded-2xl border border-line bg-card px-4 py-3 text-[15px] text-ink placeholder:text-ink-3 outline-none focus:border-terra"
            />
          </label>
        )}
      </div>
    </Sheet>
  )
}
