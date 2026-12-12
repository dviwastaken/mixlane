import { fireEvent, render, screen } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Stage } from './Stage'
import { useStore } from '@/store'
import { useUi } from '@/store/ui'
import { setLang } from '@/i18n'
import * as controller from '@/app/controller'

vi.mock('@/app/controller', () => ({
  buildProxy: vi.fn(), cancelBusy: vi.fn(), dropFiles: vi.fn(), installFfmpeg: vi.fn(), loadInitial: vi.fn(), openFiles: vi.fn(), openPath: vi.fn(), toggleFullscreen: vi.fn(),
}))

const view = () => render(<TooltipProvider><Stage /></TooltipProvider>)

beforeEach(() => {
  setLang('en')
  vi.clearAllMocks()
  useStore.setState(useStore.getInitialState(), true)
  useUi.setState(useUi.getInitialState(), true)
})

describe('empty and error states point to the next step', () => {
  it('with no clip: an open key and the recent clips', () => {
    useStore.setState({ settings: { recent: ['C:/c/a.mp4', 'C:/c/b.mp4'] } as never })
    view()
    fireEvent.click(screen.getByRole('button', { name: 'Open files' }))
    expect(controller.openFiles).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'b.mp4' }))
    expect(controller.openPath).toHaveBeenCalledWith('C:/c/b.mp4')
  })

  it.each([
    ['offline', 'Cannot reach Mixlane', 'Retry', () => controller.loadInitial],
    ['codec', 'This video codec cannot play here.', 'Fix playback', () => controller.buildProxy],
    ['ffmpeg', 'ffmpeg not found', 'Install ffmpeg', () => controller.installFfmpeg],
    ['install-failed', 'ffmpeg not found', 'Retry', () => controller.installFfmpeg],
  ] as const)('%s banner says what is wrong and offers the fix', (kind, text, action, fn) => {
    useUi.setState({ banner: { kind } })
    view()
    expect(screen.getByRole('status')).toHaveTextContent(text)
    fireEvent.click(screen.getByRole('button', { name: action }))
    expect(fn()).toHaveBeenCalled()
  })

  it('an install in progress shows no button to press', () => {
    useUi.setState({ banner: { kind: 'installing' } })
    view()
    expect(screen.getByRole('status')).toHaveTextContent('Installing…')
    expect(screen.queryByRole('button', { name: /Retry|Install/ })).toBeNull()
  })

  it('a running job shows its progress and a way to cancel', () => {
    useUi.setState({ busy: 0.4 })
    view()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(controller.cancelBusy).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Open files' })).toBeNull() // the empty state steps aside
  })
})
