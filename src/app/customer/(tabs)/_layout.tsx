import { Tabs, useRouter, type Href } from 'expo-router'
import { ClipboardList, MessageCircle, Sparkles, UserRound, UtensilsCrossed } from 'lucide-react-native'
import { useSession } from '@/entities/session'
import { afterSignIn } from '@/features/after-sign-in'
import { FloatingTabBar, TAB_ICON } from '@/shared/ui'

/**
 * The customer tabs (owner 2026-11-19): Khám phá (fork and spoon), Tin nhắn, Hỏi AI in the middle, Hoạt động, Tài khoản. The
 * payments tab is gone: there is no wallet to link any more. Hỏi AI (owner 2026-12-07, in place of Vòng quay) is a round orange
 * button that opens the assistant's own page over the tabs, so the keyboard and the chat get the whole screen.
 */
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
      <Tabs.Screen name="index" options={{ title: 'Khám phá', tabBarStyle: { position: 'absolute' }, tabBarIcon: ({ color }) => <UtensilsCrossed color={color} size={TAB_ICON} strokeWidth={1.5} /> }} />
      <Tabs.Screen name="messages" listeners={needsAccount('/customer/messages')} options={{ title: 'Tin nhắn', tabBarIcon: ({ color }) => <MessageCircle color={color} size={TAB_ICON} strokeWidth={1.5} /> }} />
      <Tabs.Screen name="assistant" listeners={openAssistant} options={{ title: 'Hỏi AI', tabBarIcon: ({ color }) => <Sparkles color={color} size={TAB_ICON} strokeWidth={2} /> }} />
      <Tabs.Screen name="orders" listeners={needsAccount('/customer/orders')} options={{ title: 'Hoạt động', tabBarIcon: ({ color }) => <ClipboardList color={color} size={TAB_ICON} strokeWidth={1.5} /> }} />
      <Tabs.Screen name="account" listeners={needsAccount('/customer/account')} options={{ title: 'Tài khoản', tabBarIcon: ({ color }) => <UserRound color={color} size={TAB_ICON} strokeWidth={1.5} /> }} />
    </Tabs>
  )
}
