import { ArrowRight } from 'lucide-react'
import { GeminiLogo } from '@/components/ui/gemini-logo'

interface AiGeneratorBarProps {
  onOpenStudio: () => void
}

export function AiGeneratorBar({ onOpenStudio }: AiGeneratorBarProps) {
  return (
    <button
      type="button"
      onClick={onOpenStudio}
      className="w-full text-left relative flex items-center justify-between gap-2 p-1 rounded-xl squircle bg-[#141414] border border-[#2E2E2E] hover:border-[#3D3D3D] hover:bg-[#161616] transition-all shadow-md cursor-pointer group"
    >
      <span className="flex-1 h-9 flex items-center gap-2.5 pl-3 pr-2 text-xs text-[#666666] group-hover:text-[#8C8C8C] transition-colors truncate">
        <GeminiLogo size={16} />
        <span className="truncate">
          Command AI to create challenges, marathons, or custom practice tracks...
        </span>
      </span>
      <span className="px-4 h-9 rounded-lg squircle bg-white text-xs font-medium flex items-center gap-1.5 border text-black transition-all shrink-0">
        <span>Generate</span>
        <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
      </span>
    </button>
  )
}
