import { fireEvent, render, screen } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { TopBar } from './TopBar'
import { setLang } from '@/i18n'
import * as controller from '@/app/controller'

vi.mock('@/app/controller', () => ({
  openFiles: vi.fn(), addRoot: vi.fn(), activate: vi.fn(), closeTab: vi.fn(), newEmptyTab: vi.fn(),
}))

beforeEach(() => {
  setLang('en')
  vi.clearAllMocks()
})

const view = () => render(<TooltipProvider><TopBar /></TooltipProvider>)

describe('top bar', () => {
  it('the folder button opens the file picker', () => {
    view()
    fireEvent.click(screen.getByRole('button', { name: 'Open files' }))
    expect(controller.openFiles).toHaveBeenCalled()
  })

  it('the plus button offers a file or a folder', () => {
    view()
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select file' }))
    expect(controller.openFiles).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Select file' })).toBeNull() // the menu closed

    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select folder' }))
    expect(controller.addRoot).toHaveBeenCalledTimes(1)
  })
})
