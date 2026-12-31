import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout'
import { HStack } from '@astryxdesign/core/Stack'
import { TextArea } from '@astryxdesign/core/TextArea'
import { useState } from 'react'

type Props = { title: string; description: string; actionLabel: string; actionVariant?: 'destructive' | 'permission-primary'; onSubmit: (reason: string) => void; onClose: () => void }

/** 반려, 정지, 이사 처리처럼 사유가 꼭 필요한 일에 쓴다. */
export function ReasonDialog({ title, description, actionLabel, actionVariant = 'destructive', onSubmit, onClose }: Props) {
  const [reason, setReason] = useState('')
  const [isTried, setIsTried] = useState(false)
  const submit = () => {
    setIsTried(true)
    if (reason.trim()) onSubmit(reason)
  }
  return (
    <Dialog isOpen onOpenChange={onClose} purpose="form" width={440}>
      <Layout
        height="auto"
        header={<DialogHeader title={title} onOpenChange={onClose} />}
        content={
          <LayoutContent>
            <TextArea
              label="사유"
              description={description}
              isRequired
              value={reason}
              onChange={setReason}
              rows={3}
              status={isTried && !reason.trim() ? { type: 'error', message: '사유를 적어 주세요.' } : undefined}
            />
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="취소" variant="ghost" onClick={onClose} />
              <Button label={actionLabel} variant={actionVariant} onClick={submit} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  )
}
