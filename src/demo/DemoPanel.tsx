import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Divider } from '@astryxdesign/core/Divider'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { use, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { paths } from '../app/paths'
import { approvalLabel, roleLabel } from '../domain/format'
import { DemoContext } from './DemoContext'
import { demoUids } from './fixtures'

const GUEST = 'guest'

const guest = [
  ['로그인', paths.login],
  ['가입 신청', paths.signup],
  ['빠른 가입', paths.signupQuick],
  ['이메일로 가입', paths.signupEmail],
  ['비밀번호 재설정', paths.resetPassword],
]
const resident = [
  ['홈', paths.home],
  ['우리 집 하자 목록', paths.defects],
  ['하자 등록', paths.defectNew],
  ['사진으로 나눠 등록', paths.defectPhotos],
  ['하자 상세', paths.defect('unit-1-2')],
  ['지운 글', paths.defectsDeleted],
  ['우리 집 도면', paths.floorplan],
  ['공용부 하자: 아파트 시설', paths.common],
  ['공용부 하자: 우리 타입', paths.commonType],
  ['하자 올리기 (타입 탭에서)', paths.commonTypeNew],
  ['하자 올리기 (시설 탭에서)', paths.commonNew],
  ['내가 올린 공용부 글', paths.commonMine],
  ['리포트 출력', paths.report],
  ['연락처', paths.contacts],
  ['입주안내문', paths.moveInGuide],
  ['내 정보', paths.me],
]
const admin = [
  ['관리자 홈', paths.admin],
  ['회원 승인·관리', paths.adminMembers],
  ['공용부 하자 승인', paths.adminCommon],
  ['동·호수 관리', paths.adminUnits],
  ['연락처 관리', paths.adminContacts],
]
const superAdmin = [
  ['관리자 홈', paths.admin],
  ['세대별 하자 통계', paths.adminStats],
  ['전체 세대 하자', paths.adminDefects],
  ['회원과 역할 지정', paths.adminMembers],
  ['도면 관리', paths.adminFloorplans],
  ['제출용 리포트', paths.adminReports],
  ['변경 기록', paths.adminLogs],
]
const groups: [title: string, viewer: string | null, screens: string[][]][] = [
  ['로그인 전', null, guest],
  ['이메일 인증 직후', demoUids.newcomer, [['우리 집 도면 고르기', paths.pending]]],
  ['승인 대기', demoUids.pending, [['승인 대기 안내', paths.pending]]],
  ['입주민', demoUids.residentA, resident],
  ['관리자', demoUids.admin, admin],
  ['최고 관리자', demoUids.superAdmin, superAdmin],
]

/** 초안을 보는 사람이 역할과 화면을 바꾸는 창. 운영 빌드에는 들어가지 않는다. */
export function DemoPanel() {
  const { uid, members, viewAs } = use(DemoContext)
  const [isOpen, setIsOpen] = useState(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const go = (viewer: string | null, path: string) => {
    // 사람을 먼저 바꿔 접근 검사가 보내는 이동을 끝낸 다음, 고른 화면으로 간다.
    flushSync(() => viewAs(viewer))
    navigate(path)
    setIsOpen(false)
  }

  return (
    <>
      <HStack gap={2} vAlign="center" hAlign="center" className="demo-launcher no-print">
        <Button label="초안 메뉴" variant="primary" size="sm" onClick={() => setIsOpen(true)} />
      </HStack>
      <Dialog isOpen={isOpen} onOpenChange={setIsOpen} width={440}>
        <Layout
          header={<DialogHeader title="초안 미리보기" subtitle={`지금 주소 ${pathname}`} onOpenChange={setIsOpen} />}
          content={
            <LayoutContent>
              <VStack gap={4}>
                <Selector
                  label="누구로 볼까요?"
                  description="모두 지어낸 사람과 호수입니다. 새로고침하면 처음 상태로 돌아갑니다."
                  value={uid ?? GUEST}
                  onChange={(value) => go(value === GUEST ? null : value, paths.home)}
                  options={[
                    { value: GUEST, label: '로그인하지 않은 사람' },
                    ...members.map((m) => ({
                      value: m.uid,
                      label: `${m.name} · ${roleLabel[m.role]} · ${approvalLabel[m.approval]}`,
                    })),
                  ]}
                />
                {groups.map(([title, viewer, screens]) => (
                  <VStack key={title} gap={1}>
                    <Divider />
                    <Text>{title}</Text>
                    <List density="compact" edge="outset">
                      {screens.map(([label, path]) => (
                        <ListItem
                          key={path}
                          label={label}
                          endContent={<Text type="supporting">{path}</Text>}
                          isSelected={pathname === path && uid === viewer}
                          onClick={() => go(viewer, path)}
                        />
                      ))}
                    </List>
                  </VStack>
                ))}
              </VStack>
            </LayoutContent>
          }
        />
      </Dialog>
    </>
  )
}
