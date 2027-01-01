import { Icon } from '@astryxdesign/core/Icon'
import { Images, Plus } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { HStack } from '@astryxdesign/core/Stack'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'

/** 하자를 등록하는 두 가지 방법. 하나씩 적거나, 사진을 먼저 올려 두고 나눠 적는다. */
export function RegisterButtons({ subdued = false }: { subdued?: boolean }) {
  const { data: waiting } = useQuery('waiting-photos', (api) => api.listWaitingPhotos())
  return (
    <HStack className="register-buttons" gap={2} wrap="wrap">
      <Button
        icon={<Icon icon={Images} size="sm" />}
        label={waiting?.length ? `사진으로 등록 (${waiting.length}장)` : '사진으로 등록'}
        size="lg"
        href={paths.defectPhotos}
      />
      <Button
        label="하자 등록"
        icon={<Icon icon={Plus} size="sm" />}
        variant={subdued ? 'secondary' : 'primary'}
        size="lg"
        href={paths.defectNew}
      />
    </HStack>
  )
}
