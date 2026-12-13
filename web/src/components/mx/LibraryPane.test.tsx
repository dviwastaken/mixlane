import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { LibraryPane } from './LibraryPane'
import { useStore } from '@/store'
import { setLang } from '@/i18n'
import type { Clip, Settings } from '@/lib/types'
import * as controller from '@/app/controller'

vi.mock('@/app/controller', () => ({
  openPath: vi.fn(), openFiles: vi.fn(), removeRoot: vi.fn(), revealClip: vi.fn(), deleteClip: vi.fn(),
}))

const clip = (name: string, folder: string, rating = 0, mtimeMs = 0, root = 'C:/Clips'): Clip =>
  ({ path: `${root}/${folder ? folder + '/' : ''}${name}`, name, root, folder, size: 1, mtimeMs, rating })
const clips = [clip('b.mp4', 'Deadlock', 3, 20), clip('a.mp4', 'Deadlock', 9, 10), clip('c.mp4', 'Apex', 0, 30)]

const view = () => render(<TooltipProvider><LibraryPane /></TooltipProvider>)
const names = () => [...document.querySelectorAll('button[title^="C:/Clips"]')].map((b) => b.querySelector('span')!.textContent)

beforeEach(() => {
  setLang('en')
  vi.clearAllMocks()
  useStore.setState(useStore.getInitialState(), true)
  useStore.setState({ clips, settings: { roots: ['C:/Clips', 'D:/OBS'], steps: { volume: 5, rating: 1, progress: 5 }, wheelOnSliders: true } as Settings })
})

describe('list', () => {
  it('groups clips by folder, folders alphabetical, clips by name', () => {
    view()
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Apex', 'Deadlock'])
    expect(names()).toEqual(['c.mp4', 'a.mp4', 'b.mp4'])
  })

  it('shows the rating on rated clips only', () => {
    view()
    expect(screen.getByTitle('C:/Clips/Deadlock/a.mp4')).toHaveTextContent('9')
    expect(screen.getByTitle('C:/Clips/Apex/c.mp4').querySelector('.lucide-star')).toBeNull()
    expect(screen.getByTitle('C:/Clips/Deadlock/a.mp4').querySelector('.lucide-star')).not.toBeNull()
  })

  it('marks the open clip', () => {
    const id = useStore.getState().addTab('C:/Clips/Deadlock/b.mp4')
    expect(id).toBe(1)
    view()
    expect(screen.getByTitle('C:/Clips/Deadlock/b.mp4')).toHaveAttribute('aria-current', 'true')
    expect(screen.getByTitle('C:/Clips/Deadlock/a.mp4')).not.toHaveAttribute('aria-current')
  })

  it('click opens here, Ctrl+click and double click open a new tab', () => {
    view()
    const a = screen.getByTitle('C:/Clips/Deadlock/a.mp4')
    fireEvent.click(a)
    expect(controller.openPath).toHaveBeenLastCalledWith('C:/Clips/Deadlock/a.mp4', { newTab: false })
    fireEvent.click(a, { ctrlKey: true })
    expect(controller.openPath).toHaveBeenLastCalledWith('C:/Clips/Deadlock/a.mp4', { newTab: true })
    fireEvent.doubleClick(a)
    expect(controller.openPath).toHaveBeenLastCalledWith('C:/Clips/Deadlock/a.mp4', { newTab: true })
  })
})

describe('tools', () => {
  it('search filters by path text, and nothing found shows a hint instead of an empty box', () => {
    view()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'apex' } })
    expect(names()).toEqual(['c.mp4'])
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'zzz' } })
    expect(screen.queryAllByRole('heading')).toHaveLength(0)
    expect(document.querySelector('svg.lucide-search-x')).toBeInTheDocument()
  })

  it('sort keys switch the order and the arrow reverses it', () => {
    view()
    fireEvent.click(screen.getByRole('button', { name: 'Rating' }))
    expect(useStore.getState().view.sort).toBe('rating')
    expect(names()).toEqual(['c.mp4', 'b.mp4', 'a.mp4']) // ascending: Apex first, then 3, 9
    fireEvent.click(screen.getByRole('button', { name: 'Order' }))
    expect(useStore.getState().view.dir).toBe(-1)
    expect(names()).toEqual(['c.mp4', 'a.mp4', 'b.mp4'])
    expect(screen.getByRole('button', { name: 'Rating' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Name' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('the rating slider hides clips below the minimum', async () => {
    view()
    fireEvent.click(screen.getByRole('button', { name: 'Rating ≥ 0' }))
    const slider = await screen.findByRole('slider', { name: 'Rating ≥' })
    slider.focus()
    for (let i = 0; i < 5; i++) fireEvent.keyDown(slider, { key: 'ArrowRight' })
    await waitFor(() => expect(useStore.getState().view.minRating).toBe(5))
    expect(names()).toEqual(['a.mp4'])
    expect(screen.getByRole('button', { name: 'Rating ≥ 5' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('lists the folders and removes one', () => {
    view()
    expect(screen.getByTitle('D:/OBS')).toHaveTextContent('OBS')
    fireEvent.click(screen.getByRole('button', { name: 'Remove OBS' }))
    expect(controller.removeRoot).toHaveBeenCalledWith('D:/OBS')
    fireEvent.click(screen.getByRole('button', { name: 'Open files' }))
    expect(controller.openFiles).toHaveBeenCalled()
  })

  it('filters that hide everything come with a way to clear them', () => {
    view()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'zzz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(useStore.getState().view).toMatchObject({ text: '', minRating: 0 })
    expect(names()).toHaveLength(3)
  })

  it('a folder without clips offers to open files instead of blaming a filter', () => {
    useStore.setState({ clips: [] })
    view()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Open files' }).length).toBeGreaterThan(1)
  })

  it('with no folder yet the empty list offers to open files', () => {
    useStore.setState({ clips: [], settings: { roots: [], steps: { volume: 5, rating: 1, progress: 5 } } as unknown as Settings })
    view()
    const add = screen.getAllByRole('button', { name: 'Open files' })
    fireEvent.click(add[add.length - 1])
    expect(controller.openFiles).toHaveBeenCalled()
  })
})

describe('clip actions', () => {
  it('reveal acts at once', () => {
    view()
    const row = screen.getByTitle('C:/Clips/Deadlock/a.mp4').parentElement!
    fireEvent.click(within(row).getByRole('button', { name: 'Show in folder' }))
    expect(controller.revealClip).toHaveBeenCalledWith('C:/Clips/Deadlock/a.mp4')
  })

  it('delete asks first and only recycles on confirm', async () => {
    view()
    const row = screen.getByTitle('C:/Clips/Deadlock/a.mp4').parentElement!
    fireEvent.click(within(row).getByRole('button', { name: 'Move to Recycle Bin' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Move this clip to the Recycle Bin?')
    expect(dialog).toHaveTextContent('a.mp4')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(controller.deleteClip).not.toHaveBeenCalled()

    fireEvent.click(within(row).getByRole('button', { name: 'Move to Recycle Bin' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Move to Recycle Bin' }))
    expect(controller.deleteClip).toHaveBeenCalledWith(expect.objectContaining({ path: 'C:/Clips/Deadlock/a.mp4' }))
  })

  it('the context menu offers open, new tab, reveal and delete', async () => {
    view()
    fireEvent.contextMenu(screen.getByTitle('C:/Clips/Deadlock/a.mp4'))
    const items = await screen.findAllByRole('menuitem')
    expect(items.map((i) => i.textContent)).toEqual(['Open', 'New tab', 'Show in folder', 'Move to Recycle Bin'])
    fireEvent.click(items[1])
    expect(controller.openPath).toHaveBeenCalledWith('C:/Clips/Deadlock/a.mp4', { newTab: true })
  })
})
