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
    '--color-background-body': ['#f2f4f6', '#14171c'],
    '--color-background-surface': ['#ffffff', '#1e232a'],
    '--color-background-card': ['#ffffff', '#1e232a'],
    '--color-background-popover': ['#ffffff', '#22272e'],
    '--color-background-muted': ['#f2f4f6', '#262c35'],
    '--color-background-gray': ['#e5e8eb', '#2f3742'],
    '--color-text-primary': ['#191f28', '#f2f4f6'],
    '--color-text-secondary': ['#4e5968', '#a3adb8'],
    '--color-icon-primary': ['#191f28', '#f2f4f6'],
    '--color-icon-secondary': ['#4e5968', '#a3adb8'],
    '--color-border': ['#e5e8eb', '#ffffff1a'],
    '--color-border-emphasized': ['#d1d6db', '#3d4550'],
    // 흰 바탕(#ffffff) 대비 3.74:1, 본문 바탕(#f2f4f6) 대비 3.41:1을 확보한다.
    '--color-border-control': ['#7b8591', '#8b95a1'],
    // 모서리는 단추 8, 카드 12 두 가지만 쓴다. 나머지 반경 토큰도 둘 중 하나로 맞춘다.
    '--radius-inner': '0.5rem',
    '--radius-element': '0.5rem',
    '--radius-container': '0.75rem',
    '--radius-page': '0.75rem',
    '--radius-chat': '0.75rem',
    // 간격은 전부 4의 배수다. Astryx 안에서 쓰는 2와 6도 4와 8로 올린다.
    '--spacing-0-5': '0.25rem',
    '--spacing-1-5': '0.5rem',
    '--size-element-sm': '36px',
    '--size-element-md': '40px',
    // 로그인 입력칸·주 버튼·하자 등록 버튼의 보이는 높이를 44로 맞춘다.
    '--size-element-lg': '44px',
    // 중요도는 굵기가 아니라 크기와 색으로 나타낸다.
    '--font-weight-medium': '400',
    '--font-weight-semibold': '400',
    '--font-weight-bold': '400',
  },
  adaptations: {
    rules: [
      {
        when: { pointer: 'coarse' },
        value: {
          tokens: {
            '--size-element-sm': '40px',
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
      'variant:secondary': {
        backgroundColor: 'var(--color-background-gray)',
        color: 'var(--color-text-primary)',
      },
      'variant:soft': {
        backgroundColor: 'var(--color-accent-muted)',
        color: 'var(--color-text-accent)',
      },
      'variant:permission': {
        backgroundColor: 'var(--color-background-purple)',
        color: 'var(--color-text-purple)',
      },
      'variant:permission-primary': {
        backgroundColor: 'var(--color-text-purple)',
        color: 'var(--color-background-purple)',
      },
    },
    'segmented-control': {
      base: {
        backgroundColor: 'var(--color-background-muted)',
        borderRadius: 'var(--radius-container)',
      },
    },
    // 8로 둥글리면 라디오 버튼처럼 보여서 체크 상자만 예외로 4를 쓴다.
    'checkbox-indicator': {
      base: { borderRadius: 'var(--spacing-1)' },
    },
    // 그래프에서는 봐야 하는 값 하나만 파랗게 칠하고 나머지 막대는 옅은 회색으로 물러나게 한다.
    'progress-bar-fill': {
      'variant:neutral': { backgroundColor: 'var(--color-border-control)' },
    },
    'selector-indicator-icon': {
      base: { color: 'inherit' },
    },
    'segmented-control-item': {
      selected: {
        backgroundColor: 'var(--color-background-surface)',
        boxShadow: '0 1px 3px var(--color-shadow)',
        color: 'var(--color-text-primary)',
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
