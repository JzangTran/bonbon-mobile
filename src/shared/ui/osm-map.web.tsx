import { createElement, useEffect, useMemo, useState, type SyntheticEvent } from 'react'
import { osmMapHtml, type OsmMapProps } from './osm-map-html'
import { radius } from './tokens'

type MapWindow = Window & { setMe?: (lat: number | null, lng: number | null, stale: boolean) => void; fitAll?: (animate: boolean) => void }

/**
 * The same map in the browser, where there is no web view. The page is served from a blob URL, not `srcdoc`: in an about:srcdoc
 * frame MapLibre's tile worker never finishes a tile, so the map stays an empty beige box and its `load` (the route line) never
 * fires. As in the app, the page is built once per pin and route and the GPS dot is then moved inside it.
 */
export function OsmMap({ lat, lng, pinColor, from, fromColor, route, routeColor, height, me, meStale, coveredBottom, fitSeq = 0 }: OsmMapProps) {
  // the page that finished loading, and its window, to move the dot in
  const [page, setPage] = useState<{ url: string; win: MapWindow | null } | null>(null)
  const url = useMemo(() => {
    const html = osmMapHtml({ lat, lng, pinColor, from, fromColor, route, routeColor, height, coveredBottom })
    return URL.createObjectURL(new Blob([html], { type: 'text/html' }))
  }, [lat, lng, pinColor, from, fromColor, route, routeColor, height, coveredBottom])
  // a fix that arrives before the page has loaded is sent once it has; no fix any more takes the dot away
  const [meLat, meLng] = [me?.lat ?? null, me?.lng ?? null]
  useEffect(() => {
    if (page?.url === url) page.win?.setMe?.(meLat, meLng, !!meStale)
  }, [page, url, meLat, meLng, meStale])
  useEffect(() => {
    if (page?.url === url && fitSeq > 0) page.win?.fitAll?.(true)
  }, [page, url, fitSeq])

  return createElement('iframe', {
    title: 'Bản đồ',
    src: url,
    onLoad: (e: SyntheticEvent<HTMLIFrameElement>) => {
      // the page is in the frame now; the blob is let go here rather than in an effect cleanup, which StrictMode runs before it loads
      URL.revokeObjectURL(url)
      setPage({ url, win: e.currentTarget.contentWindow as MapWindow | null })
    },
    style: { width: '100%', height, border: 0, borderRadius: radius.md, display: 'block' },
  })
}
