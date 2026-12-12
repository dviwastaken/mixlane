import { render, screen } from '@testing-library/react'
import App from './App'

test('shows the server version once the state call answers', async () => {
  document.head.innerHTML = '<meta name="mixlane-token" content="t0k">'
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ version: '9.9.9', platform: 'win32', ffmpeg: { available: true, version: '7' } }),
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  expect(await screen.findByText(/9\.9\.9/)).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/state', { method: 'GET', headers: { 'x-mixlane-token': 't0k' }, body: undefined })
})
