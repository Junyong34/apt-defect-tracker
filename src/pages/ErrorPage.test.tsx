import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, expect, it, vi } from 'vitest'
import { ErrorPage } from './ErrorPage'

vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('화면이 깨지면 영어 오류 대신 새로고침 버튼을 보여 준다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = () => { throw new TypeError('Failed to fetch dynamically imported module') }
  render(<RouterProvider router={createMemoryRouter([{ path: '/', Component: Broken, ErrorBoundary: ErrorPage }])} />)
  expect(await screen.findByRole('heading', { level: 1, name: '화면을 열지 못했습니다' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '새로고침' })).toBeTruthy()
  expect(screen.queryByText(/Failed to fetch/)).toBeNull()
})
