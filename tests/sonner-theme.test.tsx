import { useTheme } from 'next-themes'
import { Toaster as Sonner } from 'sonner'
import { Toaster } from '@/components/ui/sonner'

jest.mock('next-themes', () => ({
  useTheme: jest.fn(),
}))

jest.mock('sonner', () => ({
  Toaster: jest.fn(() => null),
}))

describe('Tema del Toaster', () => {
  it.each(['light', 'dark'] as const)(
    'pasa el tema %s y los colores semanticos a Sonner',
    (theme) => {
      jest.mocked(useTheme).mockReturnValue({ resolvedTheme: theme } as ReturnType<typeof useTheme>)

      const element = Toaster({})

      expect(element).toEqual(
        expect.objectContaining({
          type: Sonner,
          props: expect.objectContaining({
            theme,
            style: expect.objectContaining({
              '--normal-bg': 'var(--popover)',
              '--normal-text': 'var(--popover-foreground)',
              '--normal-border': 'var(--border)',
            }),
          }),
        }),
      )
    },
  )
})
