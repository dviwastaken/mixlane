import { visibleGroups, visibleList, type LibraryView } from './library'
import type { Clip } from '@/lib/types'

const clip = (name: string, folder: string, rating = 0, mtimeMs = 0, root = 'C:/Clips'): Clip =>
  ({ path: `${root}/${folder ? folder + '/' : ''}${name}`, name, root, folder, size: 1, mtimeMs, rating })

const clips = [
  clip('b.mp4', 'Deadlock', 3, 20), clip('a.mp4', 'Deadlock', 9, 10), clip('c.mp4', 'Apex', 0, 30), clip('top.mp4', '', 5, 40),
]
const view = (v: Partial<LibraryView> = {}): LibraryView => ({ sort: 'name', dir: 1, text: '', minRating: 0, ...v })

describe('library view', () => {
  it('groups by folder, folders sorted, root files grouped under the root name', () => {
    const g = visibleGroups(clips, view())
    expect(g.map((x) => x.title)).toEqual(['Apex', 'Clips', 'Deadlock'])
    expect(g[2].clips.map((c) => c.name)).toEqual(['a.mp4', 'b.mp4'])
  })

  it('sorts clips inside a group by rating, descending', () => {
    const g = visibleGroups(clips, view({ sort: 'rating', dir: -1 }))
    expect(g.find((x) => x.title === 'Deadlock')!.clips.map((c) => c.rating)).toEqual([9, 3])
  })

  it('filters by text and minimum rating, dropping empty groups', () => {
    expect(visibleGroups(clips, view({ text: 'apex' })).map((x) => x.title)).toEqual(['Apex'])
    expect(visibleList(clips, view({ minRating: 5 })).map((c) => c.name)).toEqual(['top.mp4', 'a.mp4'])
  })

  it('the flat list follows display order (what previous/next walk through)', () => {
    expect(visibleList(clips, view()).map((c) => c.name)).toEqual(['c.mp4', 'top.mp4', 'a.mp4', 'b.mp4'])
  })
})
