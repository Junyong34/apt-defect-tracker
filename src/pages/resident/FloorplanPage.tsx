import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useState } from 'react'
import { useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { FloorPlan } from '../../components/FloorPlan'
import { StatusLabel } from '../../components/labels'
import { Page, QueryView } from '../../components/Page'
import { Photo } from '../../components/Photo'
import { StatusFilter, type StatusFilterValue } from '../../components/StatusFilter'
import { StatusLegend } from '../../components/StatusLegend'
import { defectTitle, photoKindLabel, unitName } from '../../domain/format'
import { loadHome } from './loadHome'
import { pinsOf } from './pinsOf'

export function FloorplanPage() {
  const query = useQuery('floorplan', async (api) => ({ ...(await loadHome(api)), defects: await api.listDefects() }))
  const [status, setStatus] = useState<StatusFilterValue>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const unit = query.data?.unit

  return (
    <Page title="우리 집 도면" description={unit ? `${unitName(unit)} · ${unit.planType ?? '타입 미정'}` : undefined}>
      <QueryView query={query}>
        {({ plan, defects }) => {
          if (!plan) return <EmptyState headingLevel={2} title="아직 도면이 없습니다" description="평면 타입이 정해지고 도면이 등록되면 여기에 보입니다." />
          const shown = defects.filter((d) => status === 'all' || d.status === status)
          const selected = shown.find((d) => d.id === selectedId)
          const unplaced = shown.filter((d) => !d.pin).length
          return (
            <VStack gap={4}>
              <StatusFilter value={status} onChange={setStatus} />
              <Grid columns={{ minWidth: 320, max: 2 }} gap={5}>
                <VStack gap={2}>
                  <StatusLegend />
                  <Card padding={0}>
                    <FloorPlan
                      plan={plan}
                      mirrored={unit?.mirrored ?? false}
                      pins={pinsOf(shown)}
                      selectedPinId={selectedId}
                      onPinClick={setSelectedId}
                      label="하자 위치가 표시된 도면"
                    />
                  </Card>
                  {unplaced > 0 && <Text type="supporting">도면에 표시하지 않은 하자가 {unplaced}건 있습니다.</Text>}
                </VStack>
                {selected ? (
                  <VStack gap={3}>
                    <Heading level={2}>
                      {selected.no}. {defectTitle(selected)}
                    </Heading>
                    <StatusLabel status={selected.status} />
                    <Text>{selected.note}</Text>
                    <Grid columns={2} gap={2}>
                      {selected.photos.slice(0, 2).map((photo) => (
                        <Photo key={photo.id} photo={photo} alt={photoKindLabel[photo.kind]} caption={photoKindLabel[photo.kind]} />
                      ))}
                    </Grid>
                    {selected.photos.length > 2 && <Text type="supporting">사진 {selected.photos.length - 2}장 더 있음</Text>}
                    <HStack gap={2}>
                      <Button label="자세히 보기" variant="primary" href={paths.defect(selected.id)} />
                      <Button label="목록으로" variant="ghost" onClick={() => setSelectedId(null)} />
                    </HStack>
                  </VStack>
                ) : (
                  <List hasDividers edge="flush" header="번호를 누르면 내용과 사진이 나옵니다">
                    {shown
                      .toSorted((a, b) => a.no - b.no)
                      .map((d) => (
                        <ListItem
                          key={d.id}
                          label={`${d.no}. ${defectTitle(d)}`}
                          endContent={<StatusLabel status={d.status} />}
                          onClick={() => setSelectedId(d.id)}
                        />
                      ))}
                  </List>
                )}
              </Grid>
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}
