import geminiIconUrl from '@/assets/images/google-gemini-icon.svg'
import { cn } from '@/lib/utils'

interface GeminiLogoProps {
  className?: string
  size?: number
}

/**
 * Official 2025 Google Gemini 4-point sparkle icon.
 */
export function GeminiLogo({ className, size = 20 }: GeminiLogoProps) {
  return (
    <img
      src={geminiIconUrl}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={cn('shrink-0 select-none object-contain', className)}
    />
  )
}
