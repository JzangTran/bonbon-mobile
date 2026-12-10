import { Redirect, useLocalSearchParams } from 'expo-router'

/** A group cart invitation (`/g/{code}`, the link the web page and the share sheet carry): the join screen with the code filled in. */
export default function GroupInviteRoute() {
  const { code } = useLocalSearchParams<{ code: string }>()
  return <Redirect href={{ pathname: '/customer/group-join', params: { code: String(code ?? '').toUpperCase() } }} />
}
