import { baseName, emptyTab, openedTab, removeTab, reorderTab, type Tab } from './tabs'
import type { Media } from '@/lib/types'

const ids = (tabs: Tab[]) => tabs.map((t) => t.id)
const make = (...n: number[]) => n.map((i) => emptyTab(i))

describe('removeTab', () => {
  it('closing a background tab keeps the active one', () => {
    expect(removeTab(make(1, 2, 3), 2, 1)).toMatchObject({ activeId: 2 })
  })

  it('closing the active tab activates the one that takes its place', () => {
    const r = removeTab(make(1, 2, 3), 2, 2)
    expect(ids(r.tabs)).toEqual([1, 3])
    expect(r.activeId).toBe(3)
  })

  it('closing the last active tab activates the previous one', () => {
    expect(removeTab(make(1, 2, 3), 3, 3).activeId).toBe(2)
  })

  it('closing the only tab leaves none active', () => {
    expect(removeTab(make(1), 1, 1)).toEqual({ tabs: [], activeId: null })
  })

  it('an unknown id changes nothing', () => {
    const tabs = make(1, 2)
    expect(removeTab(tabs, 1, 9)).toEqual({ tabs, activeId: 1 })
  })
})

describe('reorderTab', () => {
  it('moves a tab before the one it is dropped on', () => {
    expect(ids(reorderTab(make(1, 2, 3, 4), 4, 2))).toEqual([1, 4, 2, 3])
    expect(ids(reorderTab(make(1, 2, 3, 4), 1, 3))).toEqual([2, 1, 3, 4])
  })

  it('ignores dropping on itself or on unknown ids', () => {
    const tabs = make(1, 2)
    expect(reorderTab(tabs, 1, 1)).toBe(tabs)
    expect(reorderTab(tabs, 1, 7)).toBe(tabs)
    expect(reorderTab(tabs, 7, 1)).toBe(tabs)
  })
})

describe('tab state', () => {
  const media = { path: 'C:/a/b.mkv', duration: 6, size: 1, container: null, video: null, audio: [] } as Media

  it('names a tab after its file, and leaves untitled tabs empty', () => {
    expect(emptyTab(1, 'C:\\clips\\apex run.mp4').name).toBe('apex run.mp4')
    expect(emptyTab(2).name).toBe('')
    expect(baseName('/home/x/clip.mkv')).toBe('clip.mkv')
  })

  it('opening a clip resets position, mix, marks and proxy but keeps the id', () => {
    const used: Tab = { ...emptyTab(5, 'old.mkv'), position: 12, volumes: [0.2], muted: [true], solo: [true], markIn: 1, markOut: 3, proxy: { key: 'k', file: 'f' } }
    const t = openedTab(used, 'C:/a/b.mkv', media, 7)
    expect(t).toMatchObject({ id: 5, name: 'b.mkv', rating: 7, position: 0, volumes: [], muted: [], solo: [], markIn: null, markOut: null, proxy: null })
    expect(t.media).toBe(media)
  })
})
