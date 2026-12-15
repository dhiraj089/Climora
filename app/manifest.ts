import type { MetadataRoute } from 'next'
import { CLIMORA_ASSETS, CLIMORA_BRAND } from '@/lib/branding'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: CLIMORA_BRAND.name,
    short_name: CLIMORA_BRAND.name,
    description: CLIMORA_BRAND.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#F3F3EB',
    theme_color: '#F3F3EB',
    icons: [
      {
        src: CLIMORA_ASSETS.icons.icon192,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: CLIMORA_ASSETS.icons.icon512,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: CLIMORA_ASSETS.icons.maskable192,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: CLIMORA_ASSETS.icons.maskable512,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
