import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { WebView } from 'react-native-webview'
import { osmMapHtml, type OsmMapProps } from './osm-map-html'
import { radius } from './tokens'

/**
 * An OpenStreetMap map. In a web view so that it also runs in Expo Go, which cannot load a native map library.
 * The page is built once per pin and route; the GPS dot is then moved inside it, so following the phone never reloads the map.
 */
export function OsmMap({ lat, lng, pinColor, from, fromColor, route, routeColor, height, me, meStale, coveredBottom, fitSeq = 0 }: OsmMapProps) {
  const view = useRef<{ injectJavaScript: (script: string) => void } | null>(null)
  const [loaded, setLoaded] = useState(false)
  const html = useMemo(
    () => osmMapHtml({ lat, lng, pinColor, from, fromColor, route, routeColor, height, coveredBottom }),
    [lat, lng, pinColor, from, fromColor, route, routeColor, height, coveredBottom],
  )
  // a fix that arrives before the page has loaded is sent once it has; no fix any more takes the dot away
  const [meLat, meLng] = [me?.lat, me?.lng]
  useEffect(() => {
    if (loaded) view.current?.injectJavaScript(`window.setMe&&window.setMe(${meLat ?? 'null'},${meLng ?? 'null'},${!!meStale});true;`)
  }, [loaded, meLat, meLng, meStale])
  // a new request to frame everything (not on the first, the page frames itself when it opens)
  useEffect(() => {
    if (loaded && fitSeq > 0) view.current?.injectJavaScript('window.fitAll&&window.fitAll(true);true;')
  }, [loaded, fitSeq])

  return (
    <View style={[styles.frame, { height }]}>
      <WebView
        ref={(webView) => {
          view.current = webView
        }}
        originWhitelist={['*']}
        source={{ html, baseUrl: 'https://bonbon.app' }}
        nestedScrollEnabled
        scrollEnabled={false}
        javaScriptEnabled
        onLoadStart={() => setLoaded(false)}
        onLoadEnd={() => setLoaded(true)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: radius.md },
})
