import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import PreferencesPage from '@/app/preferences/page'
import { showSuccess } from '@/lib/toast'

const setTheme = jest.fn()
const originalFetch = globalThis.fetch
const themeLabels = { light: 'Claro', dark: 'Oscuro', system: 'Sistema' } as const

jest.mock('next-themes', () => ({
  useTheme: () => ({ setTheme: (theme: string) => setTheme(theme) }),
}))

jest.mock('@/lib/toast', () => ({
  showSuccess: jest.fn(),
  showError: jest.fn(),
}))

describe('Preferencias de tema', () => {
  afterEach(() => {
    cleanup()
    jest.restoreAllMocks()
    setTheme.mockClear()
    globalThis.fetch = originalFetch
  })

  it.each(['light', 'dark', 'system'] as const)(
    'restaura %s desde el tenant despues de recargar y permite seleccionarlo',
    async (theme) => {
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          tenant: { id: 'tenant-test', name: 'Prueba', slug: 'prueba', systemSettings: { theme } },
        }),
      })
      globalThis.fetch = fetchMock

      const firstView = render(<PreferencesPage />)
      await waitFor(() => expect(setTheme).toHaveBeenCalledWith(theme))
      firstView.unmount()
      setTheme.mockClear()

      render(<PreferencesPage />)
      await waitFor(() => expect(setTheme).toHaveBeenCalledWith(theme))
      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(fetchMock).toHaveBeenCalledWith('/api/tenant')
      expect(screen.getByRole('button', { name: themeLabels[theme] })).toBeTruthy()
      expect(fetchMock).not.toHaveBeenCalledWith('/api/tenant', expect.objectContaining({ method: 'POST' }))
    },
  )

  it('aplica la seleccion inmediatamente sin guardar en el servidor', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tenant: { id: 'tenant-test', name: 'Prueba', slug: 'prueba', systemSettings: { theme: 'light' } },
      }),
    })
    globalThis.fetch = fetchMock
    render(<PreferencesPage />)

    fireEvent.click(await screen.findByRole('button', { name: 'Oscuro' }))
    expect(setTheme).toHaveBeenLastCalledWith('dark')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('conserva la seleccion pendiente aunque cambie la referencia de setTheme', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tenant: { id: 'tenant-test', name: 'Prueba', slug: 'prueba', systemSettings: { theme: 'dark' } },
      }),
    })
    globalThis.fetch = fetchMock
    render(<PreferencesPage />)

    const lightButton = await screen.findByRole('button', { name: 'Claro' })
    await waitFor(() => expect(setTheme).toHaveBeenCalledWith('dark'))
    fireEvent.click(lightButton)

    expect(setTheme).toHaveBeenLastCalledWith('light')
    expect(lightButton.className).toContain('bg-primary')
    expect(lightButton.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Oscuro' }).getAttribute('aria-pressed')).toBe('false')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('guarda dark en el tenant y lo restaura en una nueva carga', async () => {
    const initialTenant = {
      id: 'tenant-test',
      name: 'Prueba',
      slug: 'prueba',
      systemSettings: { theme: 'light' },
    }
    const savedTenant = {
      ...initialTenant,
      systemSettings: { theme: 'dark' },
    }
    const fetchMock = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ tenant: initialTenant }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ tenant: savedTenant }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ tenant: savedTenant }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ tenant: savedTenant }) })
    globalThis.fetch = fetchMock

    const firstView = render(<PreferencesPage />)
    await waitFor(() => expect(setTheme).toHaveBeenCalledWith('light'))
    fireEvent.click(screen.getByRole('button', { name: 'Oscuro' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith(
      'Preferencias guardadas',
      'Los cambios se aplicaron correctamente',
    ))
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/tenant', expect.objectContaining({
      method: 'POST',
    }))
    const postOptions = fetchMock.mock.calls[1][1] as RequestInit
    expect(JSON.parse(postOptions.body as string)).toEqual(expect.objectContaining({
      systemSettings: expect.objectContaining({ theme: 'dark' }),
    }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    firstView.unmount()
    setTheme.mockClear()

    render(<PreferencesPage />)
    await waitFor(() => expect(setTheme).toHaveBeenCalledWith('dark'))
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(fetchMock).toHaveBeenNthCalledWith(4, '/api/tenant')
  })
})
