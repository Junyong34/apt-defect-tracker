import { Icon } from '@astryxdesign/core/Icon'
import { Link } from '@astryxdesign/core/Link'
import { HStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { CircleArrowRight } from 'lucide-react'

/** 누르면 다른 화면이나 상세로 간다는 표시. 뒤로가기(‹)와 헷갈리지 않게 원 안의 화살표를 쓴다. */
export function MoveIcon({ color = 'primary' }: { color?: 'primary' | 'inherit' }) {
  return <Icon icon={CircleArrowRight} size="sm" color={color} className="move-icon" />
}

/** 다른 화면으로 가는 글자 링크 */
export function MoveLink({ href, label, children }: { href: string; /** 글자만으로 목적지를 알 수 없을 때 읽어 줄 이름 */ label?: string; children: string }) {
  return (
    <Link href={href} label={label} className="standalone-link">
      <HStack gap={2} vAlign="center" wrap="nowrap">
        <Text color="inherit" textWrap="nowrap">
          {children}
        </Text>
        <MoveIcon color="inherit" />
      </HStack>
    </Link>
  )
}
