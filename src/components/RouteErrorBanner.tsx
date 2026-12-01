import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { ArrowRotateClockwise } from '@saman-icons/react/sharp-outline'
import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'

export function RouteErrorBanner({ error }: ErrorComponentProps) {
  const router = useRouter()
  const message = error instanceof Error ? error.message : String(error)

  return (
    <Banner
      status="error"
      title="Something went wrong"
      description={message || 'Failed to load page'}
      endContent={
        <Button
          label="Reload"
          size="sm"
          variant="secondary"
          icon={<ArrowRotateClockwise size={14} />}
          onClick={() => void router.invalidate()}
        />
      }
    />
  )
}
