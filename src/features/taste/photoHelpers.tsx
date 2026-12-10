import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import { cx } from '../../ui/kit'

/** Lädt ein gespeichertes Foto als Object-URL und gibt sie beim Unmount wieder frei. */
export function usePhotoUrl(photoId?: number): string | null {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (photoId == null) {
      setUrl(null)
      return
    }
    let cancelled = false
    let objectUrl: string | null = null

    db.photos.get(photoId).then((photo) => {
      if (cancelled || !photo?.blob) return
      objectUrl = URL.createObjectURL(photo.blob)
      setUrl(objectUrl)
    })

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [photoId])

  return url
}

export function PhotoThumb({
  photoId,
  alt,
  className,
}: {
  photoId?: number
  alt: string
  className?: string
}) {
  const url = usePhotoUrl(photoId)
  if (photoId == null) return null
  if (!url) return <div className={cx('bg-card-2', className)} aria-hidden />
  return <img src={url} alt={alt} className={cx('object-cover', className)} loading="lazy" />
}
