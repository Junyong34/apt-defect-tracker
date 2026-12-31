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
