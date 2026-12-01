'use client'

import { useEffect, useRef, useState } from 'react'
import type { SectionMediaSlot } from '@/lib/section-media'
import { cn } from '@/lib/utils'

type Props = {
  media: SectionMediaSlot
  alt: string
  className?: string
  /** object-fit for img/video */
  fit?: 'cover' | 'fill' | 'contain'
  priority?: boolean
}

function LazySectionVideo({
  url,
  alt,
  className,
  priority,
}: {
  url: string
  alt: string
  className?: string
  priority?: boolean
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [shouldLoad, setShouldLoad] = useState(priority)
  const [isVisible, setIsVisible] = useState(priority)

  useEffect(() => {
    const el = videoRef.current
    if (!el) return

    const loadObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true)
          loadObserver.disconnect()
        }
      },
      { rootMargin: '250px 0px' }
    )

    const playObserver = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting)
      },
      { threshold: 0.1 }
    )

    loadObserver.observe(el)
    playObserver.observe(el)

    return () => {
      loadObserver.disconnect()
      playObserver.disconnect()
    }
  }, [url])

  useEffect(() => {
    const el = videoRef.current
    if (!el || !shouldLoad) return

    if (isVisible) {
      el.play().catch(() => undefined)
    } else {
      el.pause()
    }
  }, [isVisible, shouldLoad])

  return (
    <video
      ref={videoRef}
      src={shouldLoad ? url : undefined}
      preload={shouldLoad ? 'metadata' : 'none'}
      className={className}
      muted
      loop
      playsInline
      aria-label={alt}
    />
  )
}

/** Renders a section slot as looping video or image. */
export function SectionMedia({
  media,
  alt,
  className,
  fit = 'cover',
  priority = false,
}: Props) {
  const fitClass =
    fit === 'fill' ? 'object-fill' : fit === 'contain' ? 'object-contain' : 'object-cover'

  if (!media?.url) {
    return null
  }

  if (media.type === 'video') {
    return (
      <LazySectionVideo
        url={media.url}
        alt={alt}
        priority={priority}
        className={cn('h-full w-full', fitClass, className)}
      />
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={media.url}
      alt={alt}
      className={cn('h-full w-full', fitClass, className)}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
    />
  )
}

/** Absolute fill media for parent with relative + overflow hidden */
export function SectionMediaFill({
  media,
  alt,
  className,
  fit = 'cover',
  priority = false,
}: Props) {
  return (
    <SectionMedia
      media={media}
      alt={alt}
      fit={fit}
      priority={priority}
      className={cn('absolute inset-0', className)}
    />
  )
}
