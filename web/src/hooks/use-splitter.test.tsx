import { act, renderHook } from '@testing-library/react'
import { useSplitter } from './use-splitter'

const opts = (over: Partial<Parameters<typeof useSplitter>[0]> = {}) => ({
  id: 't-split', def: 200, min: 100, axis: 'x' as const, max: () => 400, fromPointer: (e: { clientX: number }) => e.clientX, ...over,
})
const key = (k: string, shiftKey = false) => ({ key: k, shiftKey, preventDefault() {} }) as never
const ptr = (clientX: number) => ({ clientX, clientY: 0, pointerId: 1, currentTarget: { setPointerCapture() {} } }) as never

beforeEach(() => localStorage.clear())

it('starts at the default, or at the saved size', () => {
  expect(renderHook(() => useSplitter(opts())).result.current.size).toBe(200)
  localStorage.setItem('mx.t-split', '320')
  expect(renderHook(() => useSplitter(opts())).result.current.size).toBe(320)
})

it('clamps a saved size that no longer fits', () => {
  localStorage.setItem('mx.t-split', '900')
  expect(renderHook(() => useSplitter(opts())).result.current.size).toBe(400)
})

it('arrow keys resize by 16, Shift by 48, within the limits, and the size is remembered', () => {
  const { result } = renderHook(() => useSplitter(opts()))
  act(() => result.current.handle.onKeyDown(key('ArrowRight')))
  expect(result.current.size).toBe(216)
  act(() => result.current.handle.onKeyDown(key('ArrowRight', true)))
  expect(result.current.size).toBe(264)
  act(() => result.current.handle.onKeyDown(key('ArrowLeft', true)))
  act(() => result.current.handle.onKeyDown(key('ArrowLeft', true)))
  act(() => result.current.handle.onKeyDown(key('ArrowLeft', true)))
  act(() => result.current.handle.onKeyDown(key('ArrowLeft', true)))
  act(() => result.current.handle.onKeyDown(key('ArrowLeft', true)))
  expect(result.current.size).toBe(100)
  expect(localStorage.getItem('mx.t-split')).toBe('100')
})

it('double click and Home go back to the default', () => {
  const { result } = renderHook(() => useSplitter(opts()))
  act(() => result.current.set(333))
  act(() => result.current.handle.onDoubleClick())
  expect(result.current.size).toBe(200)
  act(() => result.current.set(150))
  act(() => result.current.handle.onKeyDown(key('Home')))
  expect(result.current.size).toBe(200)
})

it('dragging follows the pointer and collapses below the snap point', () => {
  const collapsed: boolean[] = []
  const { result } = renderHook(() => useSplitter(opts({ snap: 60, onCollapse: (c) => collapsed.push(c) })))
  act(() => result.current.handle.onPointerDown(ptr(200)))
  expect(result.current.drag).toBe(true)
  act(() => result.current.handle.onPointerMove(ptr(300)))
  expect(result.current.size).toBe(300)
  act(() => result.current.handle.onPointerMove(ptr(40)))
  expect(collapsed.at(-1)).toBe(true)
  expect(result.current.size).toBe(300) // keeps its size while collapsed
  act(() => result.current.handle.onPointerUp())
  expect(result.current.drag).toBe(false)
})

it('exposes separator semantics', () => {
  const { result } = renderHook(() => useSplitter(opts({ axis: 'y' })))
  expect(result.current.handle).toMatchObject({ role: 'separator', 'aria-orientation': 'horizontal', 'aria-valuenow': 200, tabIndex: 0 })
})
