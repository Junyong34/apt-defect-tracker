import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import { useState } from 'react'
import { useApi, useQuery } from '../../api/context'
import type { ErasePreview, MemberRow } from '../../api/types'
import { QueryView } from '../../components/Page'
import { useAction } from '../../components/useAction'
import { contactOf, unitName } from '../../domain/format'

const plain = (name: string) => name.replace(/\s/g, '')

/** 개인정보를 지워 달라고 요청한 회원의 자료를 실제로 지우는 창. 건수를 보여주고 이름을 손으로 적게 한다. */
export function EraseDialog({ member, onDone, onClose }: { member: MemberRow; onDone: () => void; onClose: () => void }) {
  const api = useApi()
  const act = useAction()
  const toast = useToast()
  const query = useQuery(`erase-${member.uid}`, (a) => a.adminErasePreview(member.uid))
  const [typedName, setTypedName] = useState('')
  const [shared, setShared] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const home = member.unit ?? member.unitRequest

  const needsChoice = (preview: ErasePreview) => preview.sharedPosts + preview.sharedPhotos > 0
  const isReady = query.data !== undefined && !isBusy && plain(typedName) === plain(member.name) && (!needsChoice(query.data) || shared !== '')

  const erase = async (seen: ErasePreview) => {
    setIsBusy(true)
    const isErased = await act(() => api.adminEraseMember(member.uid, typedName, seen, needsChoice(seen) ? shared === 'keep' : null))
    if (isErased) {
      // 여기서 실패해도 DB에서는 이미 지워졌다. 남은 파일은 회원 화면의 알림에서 다시 지운다.
      await api.adminSweepPhotos().then(
        () => toast({ body: '완전히 삭제했습니다.' }),
        () => toast({ body: '회원 정보와 글은 지웠지만 사진 파일을 다 지우지 못했습니다. 회원 화면 위쪽의 안내에서 다시 지워 주세요.', type: 'error' }),
      )
      onDone()
      return
    }
    setIsBusy(false)
    query.reload()
  }

  return (
    <Dialog isOpen onOpenChange={onClose} purpose="form" width={520}>
      <Layout
        height="auto"
        header={<DialogHeader title={`${member.name} 님 완전 삭제`} subtitle={[contactOf(member), home && unitName(home)].filter(Boolean).join(' · ')} onOpenChange={onClose} />}
        content={
          <LayoutContent>
            <QueryView query={query}>
              {(preview) => (
                <VStack gap={5}>
                  <Banner status="error" title="되돌릴 수 없습니다" description="본인이 직접 요청했는지 확인한 뒤에만 지워 주세요. 필요한 하자 내용은 먼저 리포트로 뽑아 두세요." />
                  <MetadataList>
                    <MetadataListItem label="가입 정보">이름, 연락 수단, 동·호수 연결, 로그인 계정</MetadataListItem>
                    <MetadataListItem label="글">{`${preview.posts}건과 바뀐 기록`}</MetadataListItem>
                    <MetadataListItem label="사진">{`${preview.photos}장`}</MetadataListItem>
                    <MetadataListItem label="변경 기록">이 회원의 이름과 사유만 지우고, 처리한 일은 남깁니다</MetadataListItem>
                  </MetadataList>
                  {needsChoice(preview) && (
                    <RadioList
                      label={`다른 사람과 함께 쓰는 글 ${preview.sharedPosts}건, 사진 ${preview.sharedPhotos}장`}
                      description={preview.sharedWith.length > 0 ? `그 집에 ${preview.sharedWith.join(', ')} 님이 있습니다. 어떻게 할지 먼저 확인해 주세요.` : '다른 사람이 쓴 글에 붙인 사진입니다.'}
                      isRequired
                      value={shared}
                      onChange={setShared}
                    >
                      <RadioListItem value="keep" label="남기고, 누가 올렸는지만 지우기" description="남은 가족이 계속 보고 고칠 수 있습니다." />
                      <RadioListItem value="erase" label="함께 지우기" description="남은 가족의 화면에서도 사라집니다. 이 회원의 글에 가족이 붙인 사진도 지워집니다." />
                    </RadioList>
                  )}
                  <TextInput label="확인을 위해 회원 이름을 그대로 적어 주세요" description={member.name} isRequired value={typedName} onChange={setTypedName} />
                  <Text type="supporting">DB 백업 파일에는 최소 35일 동안 남아 있다가 차례로 지워집니다.</Text>
                </VStack>
              )}
            </QueryView>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="취소" variant="ghost" isDisabled={isBusy} onClick={onClose} />
              <Button label="완전히 삭제" variant="destructive" isDisabled={!isReady} onClick={() => query.data && erase(query.data)} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}
