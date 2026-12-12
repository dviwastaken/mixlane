import { fireEvent, render, screen } from '@testing-library/react'
import { Knob } from './Knob'

afterEach(() => vi.useRealTimers())

it('exposes slider semantics', () => {
  render(<Knob label="Rating" value={4} onChange={() => {}} onCommit={() => {}} />)
  expect(screen.getByRole('slider', { name: 'Rating' })).toHaveAttribute('aria-valuenow', '4')
})

it('arrow keys change the value and save once after a burst', () => {
  vi.useFakeTimers()
  const onChange = vi.fn(), onCommit = vi.fn()
  const { rerender } = render(<Knob label="Rating" value={4} onChange={onChange} onCommit={onCommit} />)
  const knob = screen.getByRole('slider')
  fireEvent.keyDown(knob, { key: 'ArrowUp' })
  expect(onChange).toHaveBeenLastCalledWith(5)
  rerender(<Knob label="Rating" value={5} onChange={onChange} onCommit={onCommit} />)
  fireEvent.keyDown(knob, { key: 'ArrowUp' })
  expect(onChange).toHaveBeenLastCalledWith(6)
  expect(onCommit).not.toHaveBeenCalled()
  vi.advanceTimersByTime(400)
  expect(onCommit).toHaveBeenCalledTimes(1)
  expect(onCommit).toHaveBeenCalledWith(6)
})

it('stays inside 0..max', () => {
  const onChange = vi.fn()
  render(<Knob label="Rating" value={10} onChange={onChange} onCommit={() => {}} />)
  fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowUp' })
  expect(onChange).toHaveBeenLastCalledWith(10)
})

it('dragging up raises the value live and commits when released', () => {
  const onChange = vi.fn(), onCommit = vi.fn()
  render(<Knob label="Rating" value={2} onChange={onChange} onCommit={onCommit} />)
  const knob = screen.getByRole('slider')
  fireEvent.pointerDown(knob, { clientY: 200, pointerId: 1 })
  fireEvent.pointerMove(knob, { clientY: 140, pointerId: 1 }) // 60 px up = +5
  expect(onChange).toHaveBeenLastCalledWith(7)
  fireEvent.pointerUp(knob, { pointerId: 1 })
  expect(onCommit).toHaveBeenCalledWith(7)
})

it('a click without movement saves nothing', () => {
  const onCommit = vi.fn()
  render(<Knob label="Rating" value={2} onChange={() => {}} onCommit={onCommit} />)
  const knob = screen.getByRole('slider')
  fireEvent.pointerDown(knob, { clientY: 200, pointerId: 1 })
  fireEvent.pointerUp(knob, { pointerId: 1 })
  expect(onCommit).not.toHaveBeenCalled()
})

it('a disabled knob ignores input', () => {
  const onChange = vi.fn()
  render(<Knob label="Rating" value={2} disabled onChange={onChange} onCommit={() => {}} />)
  fireEvent.pointerDown(screen.getByRole('slider'), { clientY: 200, pointerId: 1 })
  fireEvent.pointerMove(screen.getByRole('slider'), { clientY: 100, pointerId: 1 })
  expect(onChange).not.toHaveBeenCalled()
})
