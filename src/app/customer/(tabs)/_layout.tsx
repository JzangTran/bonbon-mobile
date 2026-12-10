import { Image } from 'expo-image'
import { Tabs, useRouter, type Href } from 'expo-router'
import { ClipboardList, Compass, MessageCircle, Smile } from 'lucide-react-native'
import { useSession } from '@/entities/session'
import { afterSignIn } from '@/features/after-sign-in'
import { CompassSolid, FloatingTabBar, SmileSolid, TAB_ICON } from '@/shared/ui'

/**
 * The customer tabs (owner 2026-11-19): Khám phá (a compass; a smiling face for Tài khoản, owner 2026-12-10), Tin nhắn, Hỏi AI in the middle, Hoạt động, Tài khoản. The
 * payments tab is gone: there is no wallet to link any more. Hỏi AI (owner 2026-12-07, in place of Vòng quay) is a round orange
 * button with the bonbon face that opens the assistant's own page over the tabs, so the keyboard and the chat get the whole screen.
 */
const MARK = require('../../../../assets/brand/bonbon-mark-128.webp')

export default function CustomerTabsLayout() {
  const { session } = useSession()
  const router = useRouter()
  // Tabs that belong to an account: a guest stays where they are, and the sign-in sheet rises over it; signing in then opens the tab.
  const needsAccount = (href: Href) => ({
    tabPress: (event: { preventDefault: () => void }) => {
      if (session) return
      event.preventDefault()
      afterSignIn(href)
      router.push('/login')
    },
  })
  const openAssistant = {
    tabPress: (event: { preventDefault: () => void }) => {
      event.preventDefault()
      if (session) {
        router.push('/customer/assistant')
        return
      }
      afterSignIn('/customer/assistant')
      router.push('/login')
    },
  }
  return (
    <Tabs tabBar={(props) => <FloatingTabBar {...props} prominent="assistant" />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Khám phá', tabBarStyle: { position: 'absolute' }, tabBarIcon: ({ color, focused }) => (focused ? <CompassSolid color={color} size={TAB_ICON} /> : <Compass color={color} size={TAB_ICON} strokeWidth={1.5} />) }} />
      <Tabs.Screen name="messages" listeners={needsAccount('/customer/messages')} options={{ title: 'Tin nhắn', tabBarIcon: ({ color, focused }) => <MessageCircle color={color} fill={focused ? color : 'none'} size={TAB_ICON} strokeWidth={1.5} /> }} />
      <Tabs.Screen name="assistant" listeners={openAssistant} options={{ title: 'Hỏi AI', tabBarIcon: () => <Image source={MARK} style={{ width: 36, height: 28 }} contentFit="contain" accessible={false} /> }} />
      <Tabs.Screen name="orders" listeners={needsAccount('/customer/orders')} options={{ title: 'Hoạt động', tabBarIcon: ({ color, focused }) => <ClipboardList color={color} fill={focused ? color : 'none'} size={TAB_ICON} strokeWidth={1.5} /> }} />
      <Tabs.Screen name="account" listeners={needsAccount('/customer/account')} options={{ title: 'Tài khoản', tabBarIcon: ({ color, focused }) => (focused ? <SmileSolid color={color} size={TAB_ICON} /> : <Smile color={color} size={TAB_ICON} strokeWidth={1.5} />) }} />
    </Tabs>
  )
}
