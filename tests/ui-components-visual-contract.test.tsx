import { render, screen } from '@testing-library/react'
import { Badge, badgeVariants } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

describe('Contrato visual de controles compartidos', () => {
  it('mantiene variantes, tamanos y estados del boton, incluido asChild', () => {
    for (const variant of ['default', 'destructive', 'outline', 'secondary', 'ghost', 'link'] as const) {
      expect(buttonVariants({ variant })).toContain('rounded-lg')
    }
    for (const size of ['default', 'sm', 'lg', 'icon', 'icon-sm', 'icon-lg'] as const) {
      expect(buttonVariants({ size })).toContain('focus-visible:outline-ring')
    }

    render(
      <>
        <Button disabled aria-invalid="true">Guardar</Button>
        <Button variant="outline" size="sm" asChild><a href="#ejemplo">Enlace</a></Button>
        <Button variant="destructive">Eliminar</Button>
      </>,
    )
    const disabled = screen.getByRole('button', { name: 'Guardar' })
    expect(disabled.hasAttribute('disabled')).toBe(true)
    expect(disabled.getAttribute('aria-invalid')).toBe('true')
    expect(disabled.className).toContain('focus-visible:outline-ring')
    expect(disabled.className).toContain('rounded-lg')
    expect(screen.getByRole('link', { name: 'Enlace' }).className).toContain('border-primary')
    expect(screen.getByRole('link', { name: 'Enlace' }).className).toContain('h-8')
    expect(screen.getByRole('button', { name: 'Eliminar' }).className).toContain('dark:text-primary-foreground')
  })

  it('presenta la tarjeta pasiva sin hover interactivo y conserva slots', () => {
    render(<Card><CardHeader><CardTitle>Titulo</CardTitle></CardHeader><CardContent>Contenido</CardContent></Card>)
    const card = screen.getByText('Titulo').closest('[data-slot="card"]')
    expect(card?.className).toContain('border-border')
    expect(card?.className).toContain('rounded-lg')
    expect(card?.className).toContain('shadow-sm')
    expect(card?.className).not.toMatch(/hover:|cursor-pointer|transition-shadow/)
    expect(screen.getByText('Contenido').getAttribute('data-slot')).toBe('card-content')
  })

  it('conserva tipo, invalidez, deshabilitado y foco perceptible en input', () => {
    render(<Input aria-label="Codigo" type="text" aria-invalid="true" disabled placeholder="Ejemplo" />)
    const input = screen.getByRole('textbox', { name: 'Codigo' })
    expect(input.hasAttribute('disabled')).toBe(true)
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('placeholder')).toBe('Ejemplo')
    expect(input.className).toContain('border-border')
    expect(input.className).toContain('focus-visible:border-ring')
    expect(input.className).toContain('aria-invalid:focus-visible:border-destructive')
  })

  it('mantiene las variantes y el enlace de badge con foco visible', () => {
    for (const variant of ['default', 'secondary', 'destructive', 'outline'] as const) {
      expect(badgeVariants({ variant })).toContain('focus-visible:outline-ring')
    }
    render(<>
      <Badge variant="destructive">Error</Badge>
      <Badge variant="outline" asChild><a href="#estado">Estado</a></Badge>
    </>)
    expect(screen.getByText('Error').className).toContain('dark:text-primary-foreground')
    expect(screen.getByRole('link', { name: 'Estado' }).className).toContain('rounded-lg')
    expect(screen.getByRole('link', { name: 'Estado' }).className).toContain('focus-visible:outline-ring')
  })
})
