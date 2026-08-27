import { DiscordContextProvider } from '../hooks/useDiscordSdk'
import { SyncContextProvider } from '@robojs/sync' // или SyncProvider
import Activity from './Activity'

export default function App() {
  return (
    <DiscordContextProvider authenticate scope={['identify', 'guilds']}>
      <SyncContextProvider>
        <Activity />
      </SyncContextProvider>
    </DiscordContextProvider>
  )
}