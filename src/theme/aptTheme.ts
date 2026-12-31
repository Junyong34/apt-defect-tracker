import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral'

const fallbacks = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'

/** 고친 뒤에는 `npm run theme`으로 apt.css와 apt.js를 다시 만든다. */
export const aptTheme = defineTheme({
  name: 'apt',
  extends: neutralTheme,
  typography: {
    body: { family: 'Pretendard Variable', fallbacks },
    heading: { family: 'Pretendard Variable', fallbacks },
  },
  tokens: {
    '--color-accent': ['#1d4f8f', '#8fbdf2'],
    '--color-accent-muted': ['#1d4f8f1a', '#8fbdf226'],
    '--color-icon-accent': ['#1d4f8f', '#8fbdf2'],
    '--color-text-accent': ['#1d4f8f', '#8fbdf2'],
    '--color-on-accent': ['#ffffff', '#0b1e36'],
    '--color-background-body': ['#eef2f6', '#14181d'],
    // 흰 바탕(#ffffff) 대비 3.74:1, 본문 바탕(#eef2f6) 대비 3.34:1을 확보한다.
    '--color-border-control': ['#848484', '#8e8e8e'],
    // 로그인 입력칸·주 버튼·하자 등록 버튼의 보이는 높이를 44로 맞춘다.
    '--size-element-lg': '44px',
  },
  adaptations: {
    rules: [
      {
        when: { pointer: 'coarse' },
        value: {
          tokens: {
            '--size-element-sm': '36px',
            '--size-element-md': '44px',
            '--size-element-lg': '44px',
          },
        },
      },
    ],
  },
  components: {
    // 권한에 따라 보이는 작업은 상태색(빨강·노랑·초록)과 구분하고, 주 작업만 진하게 표시한다.
    button: {
      'variant:permission': {
        backgroundColor: 'var(--color-background-purple)',
        color: 'var(--color-text-purple)',
      },
      'variant:permission-primary': {
        backgroundColor: 'var(--color-text-purple)',
        color: 'var(--color-background-purple)',
      },
    },
    // 글자 200%에서도 관리자 모바일 상단의 제목과 역할이 잘리지 않게 높이를 내용에 맞춘다.
    'side-nav': {
      'mode:topbar': {
        height: 'auto',
        minHeight: 'var(--spacing-12)',
        overflow: 'visible',
        paddingBlock: 'var(--spacing-1)',
      },
    },
    'side-nav-heading': {
      base: {
        minHeight: 'var(--spacing-8)',
        paddingBlock: 'var(--spacing-1)',
      },
    },
    // 하자 등록에서 선택지가 글자가 아니라 버튼으로 보이게 한다.
    'toggle-button': {
      base: { boxShadow: 'inset 0 0 0 1px var(--color-border-control)' },
      'isPressed:true': {
        backgroundColor: 'var(--color-accent)',
        color: 'var(--color-on-accent)',
        boxShadow: 'none',
      },
    },
  },
})
