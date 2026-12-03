'use client'

import { useState, useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { Sidebar } from './sidebar'
import { Button } from '@/components/ui/button'
import { Menu, Bell } from 'lucide-react'
import { AiChatWrapper } from '@/components/ai/ai-chat-wrapper'

interface MainLayoutProps {
  children: React.ReactNode
}

const desktopSidebarQuery = '(min-width: 1024px)'

export function MainLayout({ children }: Readonly<MainLayoutProps>) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isDesktop, setIsDesktop] = useState(false)
  const [isClient, setIsClient] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const sidebarRef = useRef<HTMLDivElement>(null)
  const previousMenuOpen = useRef<boolean | null>(null)
  const pathname = usePathname()
  const mobileMenuOpen = sidebarOpen && !isDesktop

  // Asegurar que el componente esté montado en el cliente
  useEffect(() => {
    const mediaQuery = window.matchMedia(desktopSidebarQuery)
    const syncSidebarState = (matches: boolean) => {
      setIsDesktop(matches)
      setSidebarOpen(matches)
    }

    const timeoutId = setTimeout(() => {
      syncSidebarState(mediaQuery.matches)
      setIsClient(true)
    }, 0)

    const handleViewportChange = (event: MediaQueryListEvent) => {
      syncSidebarState(event.matches)
    }

    mediaQuery.addEventListener('change', handleViewportChange)

    return () => {
      clearTimeout(timeoutId)
      mediaQuery.removeEventListener('change', handleViewportChange)
    }
  }, [])

  useEffect(() => {
    if (!isClient || isDesktop) {
      previousMenuOpen.current = null
      return
    }

    if (previousMenuOpen.current !== null && previousMenuOpen.current !== mobileMenuOpen) {
      if (mobileMenuOpen) {
        sidebarRef.current?.querySelector<HTMLButtonElement>('button[aria-label="Cerrar menú"]')?.focus()
      } else {
        menuButtonRef.current?.focus()
      }
    }
    previousMenuOpen.current = mobileMenuOpen
  }, [isClient, isDesktop, mobileMenuOpen])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        setSidebarOpen(false)
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [mobileMenuOpen])
  
  // No mostrar sidebar en páginas de autenticación
  const isAuthPage = pathname?.startsWith('/auth/')

  if (!isClient) {
    // Renderizar un placeholder mientras se hidrata
    return <div className="min-h-screen bg-background">{children}</div>
  }

  if (isAuthPage) {
    return <>{children}</>
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <Sidebar isOpen={sidebarOpen} onToggle={() => setSidebarOpen(!sidebarOpen)} sidebarRef={sidebarRef} />

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden" inert={mobileMenuOpen} aria-hidden={mobileMenuOpen}>
        {/* Top header */}
        <header className="bg-primary text-primary-foreground dark:bg-sidebar dark:text-sidebar-foreground border-b border-sidebar-border h-16 shrink-0">
          <div className="flex items-center justify-between px-4 h-full">
            <div className="flex items-center">
              <Button
                ref={menuButtonRef}
                variant="ghost"
                size="icon"
                aria-label={sidebarOpen ? 'Cerrar menú' : 'Abrir menú'}
                aria-expanded={sidebarOpen}
                className="rounded-full text-inherit hover:bg-primary-foreground/15 hover:text-inherit dark:hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-primary-foreground"
                onClick={() => setSidebarOpen(!sidebarOpen)}
              >
                <Menu className="h-5 w-5" />
              </Button>
              <h1 className="ml-4 text-xl font-heading font-semibold truncate">
                CFDI Task Manager
              </h1>
            </div>
            
            <div className="flex items-center space-x-4 shrink-0">
              <Button variant="ghost" size="icon" aria-label="Notificaciones" className="rounded-full text-inherit hover:bg-primary-foreground/15 hover:text-inherit dark:hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-primary-foreground">
                <Bell className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </header>

        {/* Main content area */}
        <main className="flex-1 overflow-y-auto bg-background relative">
          {children}
        </main>
      </div>
      
      {/* AI Chat Assistant */}
      <div inert={mobileMenuOpen} aria-hidden={mobileMenuOpen}>
        <AiChatWrapper />
      </div>
    </div>
  )
}
