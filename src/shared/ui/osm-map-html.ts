const STYLE = process.env.EXPO_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/liberty'
const MAPLIBRE = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl'

type Spot = { lat: number; lng: number }

export type OsmMapProps = {
  lat: number
  lng: number
  height: number
  /** The phone's position, drawn as a blue dot. A change moves the dot without reloading the map. */
  me?: Spot | null
  /** The dot is an old position (the phone went quiet): drawn grey and faded instead of live blue. */
  meStale?: boolean
  pinColor: string
  /** A second pin, where the trip starts (the shop); the map then frames both pins. */
  from?: Spot | null
  fromColor?: string
  /** The road from {@code from} to the pin, drawn as a line. */
  route?: Spot[]
  routeColor?: string
  /** Pixels at the bottom covered by something over the map (a sheet): the pins are framed in the part above it. */
  coveredBottom?: number
  /** Each increase frames the pins, the road and the dot again (the user panned away, or the dot is far from the rest). */
  fitSeq?: number
}

/**
 * A page with a MapLibre map of OpenStreetMap data: streets, water and buildings, pinch to zoom, a pin, the GPS dot and
 * the credit. {@code window.setMe(lat, lng, stale)} moves the dot afterwards; {@code setMe(null)} takes it away.
 */
export function osmMapHtml({ lat, lng, me, meStale, pinColor, from, fromColor, route, routeColor, coveredBottom = 0 }: OsmMapProps) {
  const line = route && route.length > 1 ? route.map((p) => [p.lng, p.lat]) : null
  const frame = [[lng, lat], ...(from ? [[from.lng, from.lat]] : []), ...(line ?? [])]
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="${MAPLIBRE}.css"><style>html,body,#map{margin:0;height:100%;width:100%}.me{width:14px;height:14px;border-radius:50%;background:#2F7BF6;border:2px solid #fff;box-shadow:0 0 4px rgba(0,0,0,.4)}.me.stale{background:#9AA0A6;opacity:.75}</style></head>
<body><div id="map"></div><script src="${MAPLIBRE}.js"></script><script>
const map=new maplibregl.Map({container:'map',style:${JSON.stringify(STYLE)},center:[${lng},${lat}],zoom:15.5,attributionControl:{compact:true}});
${coveredBottom ? `map.setPadding({top:0,bottom:${Math.round(coveredBottom)},left:0,right:0});` : ''}
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
new maplibregl.Marker({color:${JSON.stringify(pinColor)}}).setLngLat([${lng},${lat}]).addTo(map);
${from ? `new maplibregl.Marker({color:${JSON.stringify(fromColor ?? '#555555')}}).setLngLat([${from.lng},${from.lat}]).addTo(map);` : ''}
const frame=${JSON.stringify(frame)};const framePadding={top:56,left:48,right:48,bottom:48};
let meMarker=null;
window.fitAll=function(animate){const pts=meMarker?frame.concat([[meMarker.getLngLat().lng,meMarker.getLngLat().lat]]):frame;if(pts.length<2)return;map.fitBounds(pts.reduce((b,p)=>b.extend(p),new maplibregl.LngLatBounds(pts[0],pts[0])),{padding:framePadding,maxZoom:17,duration:animate?500:0});};
window.fitAll(false);
${line ? `map.on('load',()=>{map.addSource('route',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:${JSON.stringify(line)}}}});map.addLayer({id:'route-casing',type:'line',source:'route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#ffffff','line-width':8}});map.addLayer({id:'route',type:'line',source:'route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':${JSON.stringify(routeColor ?? '#2F7BF6')},'line-width':5}});});` : ''}
window.setMe=function(la,ln,stale){if(la==null){if(meMarker){meMarker.remove();meMarker=null;}return;}if(!meMarker){const dot=document.createElement('div');dot.className='me';meMarker=new maplibregl.Marker({element:dot}).setLngLat([ln,la]).addTo(map);}else{meMarker.setLngLat([ln,la]);}meMarker.getElement().classList.toggle('stale',!!stale);};
${me ? `window.setMe(${me.lat},${me.lng},${!!meStale});window.fitAll(false);` : ''}
</script></body></html>`
}
