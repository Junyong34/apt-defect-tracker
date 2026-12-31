import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useQuery } from '../../api/context'
import type { MemberRow } from '../../api/types'
import { paths } from '../../app/paths'
import { useCanOpen } from '../../auth/useCanOpen'
import { approvalLabel, contactOf, orientationLabel, roleLabel, shortDate, unitName } from '../../domain/format'

export type MemberAction = 'suspend' | 'restore' | 'moveOut' | 'grantSuper' | 'grantAdmin' | 'revokeAdmin' | 'erase'

/** 회원 한 명의 상태와 이력을 보고 권한을 바꾸는 창 */
export function MemberDialog({ member, onAction, onClose }: { member: MemberRow; onAction: (action: MemberAction) => void; onClose: () => void }) {
  const isSuper = useCanOpen('superAdmin')
  const logs = useQuery(`member-logs-${member.uid}`, async (api) => (isSuper ? api.adminLogPage({ targetUid: member.uid }, 1) : null))
  const isApproved = member.approval === 'approved'
  const canErase = isSuper && !isApproved && member.role === 'resident'
  return (
    <Dialog isOpen onOpenChange={onClose} width={560}>
      <Layout
        height="auto"
        header={<DialogHeader title={`${member.name} (${member.relation})`} subtitle={contactOf(member)} onOpenChange={onClose} />}
        content={
          <LayoutContent>
            <VStack gap={5}>
              <MetadataList>
                <MetadataListItem label="상태">{`${approvalLabel[member.approval]} · ${roleLabel[member.role]}`}</MetadataListItem>
                {member.reason && <MetadataListItem label="남긴 사유">{member.reason}</MetadataListItem>}
                <MetadataListItem label="동·호수">
                  {member.unit && !isSuper ? (
                    unitName(member.unit)
                  ) : member.unit ? (
                    <Link href={`${paths.adminDefects}?q=${encodeURIComponent(unitName(member.unit))}`}>{`${unitName(member.unit)} 하자 보기`}</Link>
                  ) : (
                    '없음'
                  )}
                </MetadataListItem>
                {member.unit && (
                  <MetadataListItem label="평면">{`${member.unit.planType ?? '타입 미정'} · ${orientationLabel(member.unit.mirrored)}`}</MetadataListItem>
                )}
                <MetadataListItem label="같은 호수 사람">{member.sameUnitNames.join(', ') || '없음'}</MetadataListItem>
                <MetadataListItem label="마지막 신청일">{shortDate(member.requestedOn)}</MetadataListItem>
              </MetadataList>
              {isSuper && member.quickCode && <Text color="secondary">빠른 가입 회원은 관리자로 지정할 수 없습니다. 이메일로 가입한 계정만 됩니다.</Text>}
              {isSuper && isApproved && member.role === 'resident' && <Text color="secondary">완전 삭제를 요청받았다면 먼저 일시 정지해 주세요. 정지한 뒤에 완전 삭제 버튼이 나옵니다.</Text>}
              {!member.canManage && <Text color="secondary">관리자와 최고 관리자의 권한은 최고 관리자만 바꿉니다.</Text>}
              {isSuper && <VStack gap={2}>
                <Heading level={3}>이력</Heading>
                {logs.data?.total === 0 && <Text color="secondary">남은 기록이 없습니다.</Text>}
                <List hasDividers density="compact">
                  {(logs.data?.rows ?? []).map((log) => (
                    <ListItem key={log.id} label={log.action} description={[`${log.at} ${log.actor}`, log.reason].filter(Boolean).join(' · ')} />
                  ))}
                </List>
                {logs.data && logs.data.total > logs.data.rows.length && <Text color="secondary">{`최근 ${logs.data.rows.length}건입니다. 이전 기록은 변경 기록에서 이름으로 찾아 주세요.`}</Text>}
              </VStack>}
            </VStack>
          </LayoutContent>
        }
        footer={
          member.canManage && (isApproved || member.approval === 'suspended' || canErase) && (
            <LayoutFooter>
              <HStack gap={2} hAlign="end" wrap="wrap">
                {canErase && <Button label="완전 삭제" variant="destructive" onClick={() => onAction('erase')} />}
                {isSuper && isApproved && !member.quickCode && member.role !== 'superAdmin' && <Button label="최고 관리자로 지정" variant="permission" onClick={() => onAction('grantSuper')} />}
                {isSuper && isApproved && !member.quickCode && member.role !== 'admin' && <Button label="관리자로 지정" variant="permission" onClick={() => onAction('grantAdmin')} />}
                {isSuper && isApproved && member.role !== 'resident' && <Button label="일반으로 변경" variant="permission" onClick={() => onAction('revokeAdmin')} />}
                {member.unit && <Button label="이사 처리" variant="permission" onClick={() => onAction('moveOut')} />}
                {isApproved && <Button label="일시 정지" variant="permission" onClick={() => onAction('suspend')} />}
                {member.approval === 'suspended' && <Button label="정지 해제" variant="permission-primary" onClick={() => onAction('restore')} />}
              </HStack>
            </LayoutFooter>
          )
        }
      />
    </Dialog>
  )
}
