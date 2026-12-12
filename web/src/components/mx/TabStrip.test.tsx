import { fireEvent, render, screen } from '@testing-library/react'
import { TabStrip } from './TabStrip'
import { useStore } from '@/store'
import { setLang } from '@/i18n'
import * as controller from '@/app/controller'

vi.mock('@/app/controller', () => ({ activate: vi.fn(), closeTab: vi.fn(), openFiles: vi.fn() }))

beforeEach(() => {
  setLang('en')
  vi.clearAllMocks()
  useStore.setState(useStore.getInitialState(), true)
  const s = useStore.getState()
  s.addTab('C:/clips/apex.mp4'); s.addTab('C:/clips/deadlock.mp4'); s.addTab()
  useStore.setState({ activeId: 1 })
})

it('shows the file name, or a label for an untitled tab, and marks the active one', () => {
  render(<TabStrip />)
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['apex.mp4', 'deadlock.mp4', 'New tab'])
  expect(screen.getByRole('tab', { name: /apex/ })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('tab', { name: /deadlock/ })).toHaveAttribute('aria-selected', 'false')
})

it('clicking a tab activates it', () => {
  render(<TabStrip />)
  fireEvent.click(screen.getByRole('tab', { name: /deadlock/ }))
  expect(controller.activate).toHaveBeenCalledWith(2)
})

it('the close button closes without activating', () => {
  render(<TabStrip />)
  fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[1])
  expect(controller.closeTab).toHaveBeenCalledWith(2)
  expect(controller.activate).not.toHaveBeenCalled()
})

it('middle click and Delete close a tab', () => {
  render(<TabStrip />)
  fireEvent(screen.getByRole('tab', { name: /deadlock/ }), new MouseEvent('auxclick', { bubbles: true, button: 1 }))
  expect(controller.closeTab).toHaveBeenCalledWith(2)
  fireEvent.keyDown(screen.getByRole('tab', { name: /apex/ }), { key: 'Delete' })
  expect(controller.closeTab).toHaveBeenCalledWith(1)
})

it('Enter activates, arrows move focus', () => {
  render(<TabStrip />)
  const [a, b] = screen.getAllByRole('tab')
  fireEvent.keyDown(b, { key: 'Enter' })
  expect(controller.activate).toHaveBeenCalledWith(2)
  fireEvent.keyDown(a, { key: 'ArrowRight' })
  expect(b).toHaveFocus()
})

it('drag and drop reorders tabs', () => {
  render(<TabStrip />)
  const data = new Map<string, string>()
  const dataTransfer = { setData: (k: string, v: string) => data.set(k, v), getData: (k: string) => data.get(k) ?? '', types: ['text/x-mixlane-tab'] }
  const [a, , c] = screen.getAllByRole('tab')
  fireEvent.dragStart(c, { dataTransfer })
  fireEvent.dragOver(a, { dataTransfer })
  fireEvent.drop(a, { dataTransfer })
  expect(useStore.getState().tabs.map((t) => t.id)).toEqual([3, 1, 2])
})

it('double click on the empty strip opens the file picker', () => {
  render(<TabStrip />)
  fireEvent.doubleClick(screen.getByRole('tablist'))
  expect(controller.openFiles).toHaveBeenCalled()
})
