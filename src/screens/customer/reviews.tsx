import { useLocalSearchParams } from 'expo-router'
import { Screen } from '@/shared/ui'
import { ShopReviewsCard } from './shop-reviews'

/** A shop's reviews on their own page, opened from the rating under the shop's name. */
export default function ShopReviewsScreen() {
  const { vendorId } = useLocalSearchParams<{ vendorId: string }>()
  return <Screen>{vendorId ? <ShopReviewsCard vendorId={vendorId} /> : null}</Screen>
}
