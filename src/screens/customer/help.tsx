import { useLocalSearchParams, useRouter } from 'expo-router'
import { HelpCenter } from '@/widgets/help-center'

/** "Trung tâm trợ giúp": the web help center inside the app, under the stack's own header; {@code article} opens one article. */
export default function CustomerHelpScreen() {
  const router = useRouter()
  const { article } = useLocalSearchParams<{ article?: string }>()
  return <HelpCenter article={article} onContact={() => router.push('/customer/support')} />
}
