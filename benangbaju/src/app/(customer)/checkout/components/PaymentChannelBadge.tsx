import React from 'react'
import { cn } from '@/lib/utils'

interface PaymentChannelBadgeProps {
  channelCode?: string | null
  channelName?: string | null
  isMalaysia?: boolean
  className?: string
}

interface BrandBadgeSpec {
  short: string
  bg: string
  text: string
  border: string
  accentBar?: string
}

function resolveBrandBadge(
  channelCode?: string | null,
  channelName?: string | null,
  isMalaysia?: boolean
): BrandBadgeSpec {
  if (isMalaysia) {
    return {
      short: 'DuitNow',
      bg: 'bg-[#ED2E68]/10',
      text: 'text-[#C81D53]',
      border: 'border-[#ED2E68]/25',
    }
  }

  const key = `${channelCode || ''} ${channelName || ''}`.toUpperCase()

  if (key.includes('QRIS')) {
    return {
      short: 'QRIS',
      bg: 'bg-[#2D2640]',
      text: 'text-[#FAF8F5]',
      border: 'border-[#2D2640]',
    }
  }
  if (key.includes('BCA')) {
    return {
      short: 'BCA',
      bg: 'bg-[#005DAA]/10',
      text: 'text-[#005DAA]',
      border: 'border-[#005DAA]/25',
    }
  }
  if (key.includes('MANDIRI')) {
    return {
      short: 'MDR',
      bg: 'bg-[#003D79]/10',
      text: 'text-[#003D79]',
      border: 'border-[#003D79]/25',
      accentBar: '#FFB700',
    }
  }
  if (key.includes('BNI')) {
    return {
      short: 'BNI',
      bg: 'bg-[#F15A23]/10',
      text: 'text-[#C84312]',
      border: 'border-[#F15A23]/25',
    }
  }
  if (key.includes('BRI')) {
    return {
      short: 'BRI',
      bg: 'bg-[#00529C]/10',
      text: 'text-[#00529C]',
      border: 'border-[#00529C]/25',
    }
  }
  if (key.includes('PERMATA')) {
    return {
      short: 'PMT',
      bg: 'bg-[#00833E]/10',
      text: 'text-[#006B32]',
      border: 'border-[#00833E]/25',
    }
  }
  if (key.includes('CIMB')) {
    return {
      short: 'CIMB',
      bg: 'bg-[#780000]/10',
      text: 'text-[#780000]',
      border: 'border-[#780000]/25',
    }
  }
  if (key.includes('BSI')) {
    return {
      short: 'BSI',
      bg: 'bg-[#00A39D]/10',
      text: 'text-[#007B77]',
      border: 'border-[#00A39D]/25',
    }
  }
  if (key.includes('DANA')) {
    return {
      short: 'DANA',
      bg: 'bg-[#118EEA]/12',
      text: 'text-[#0B6EBA]',
      border: 'border-[#118EEA]/25',
    }
  }
  if (key.includes('OVO')) {
    return {
      short: 'OVO',
      bg: 'bg-[#4C3494]/12',
      text: 'text-[#4C3494]',
      border: 'border-[#4C3494]/25',
    }
  }
  if (key.includes('SHOPEE')) {
    return {
      short: 'SPay',
      bg: 'bg-[#EE4D2D]/12',
      text: 'text-[#D03B1D]',
      border: 'border-[#EE4D2D]/25',
    }
  }
  if (key.includes('GOPAY')) {
    return {
      short: 'GoPay',
      bg: 'bg-[#00AED6]/12',
      text: 'text-[#0082A1]',
      border: 'border-[#00AED6]/25',
    }
  }
  if (key.includes('ALFA')) {
    return {
      short: 'ALFA',
      bg: 'bg-[#D71149]/10',
      text: 'text-[#B80D3D]',
      border: 'border-[#D71149]/25',
    }
  }
  if (key.includes('INDOMARET')) {
    return {
      short: 'IDM',
      bg: 'bg-[#005DAB]/10',
      text: 'text-[#005DAB]',
      border: 'border-[#005DAB]/25',
      accentBar: '#ED1C24',
    }
  }
  if (key.includes('DOKU')) {
    return {
      short: 'DOKU',
      bg: 'bg-[#E1251B]/10',
      text: 'text-[#C11B12]',
      border: 'border-[#E1251B]/25',
    }
  }

  return {
    short: 'PAY',
    bg: 'bg-brand-blue-soft',
    text: 'text-brand-plum',
    border: 'border-brand-blue-stroke',
  }
}

export function PaymentChannelBadge({
  channelCode,
  channelName,
  isMalaysia = false,
  className,
}: PaymentChannelBadgeProps): React.JSX.Element {
  const spec = resolveBrandBadge(channelCode, channelName, isMalaysia)

  return (
    <div
      className={cn(
        'relative w-12 h-8 rounded-lg border flex items-center justify-center shrink-0 overflow-hidden select-none',
        spec.bg,
        spec.border,
        className
      )}
      aria-hidden="true"
    >
      <span className={cn('font-sans font-extrabold text-[10px] tracking-tight leading-none', spec.text)}>
        {spec.short}
      </span>
      {spec.accentBar && (
        <span
          className="absolute bottom-0 inset-x-0 h-[2.5px]"
          style={{ backgroundColor: spec.accentBar }}
        />
      )}
    </div>
  )
}
