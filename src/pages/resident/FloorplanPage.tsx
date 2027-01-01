import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Icon } from '@astryxdesign/core/Icon'
import { List, ListItem } from '@astryxdesign/core/List'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { ToggleButton } from '@astryxdesign/core/ToggleButton'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { FloorPlan } from '../../components/FloorPlan'
import { StatusLabel } from '../../components/labels'
import { Page, QueryView } from '../../components/Page'
import { Photo } from '../../components/Photo'
import { StatusFilter } from '../../components/StatusFilter'
import { StatusLegend } from '../../components/StatusLegend'
import { useAction } from '../../components/useAction'
import { useListFilters } from '../../components/useListFilters'
import { defectTitle, photoKindLabel, unitName } from '../../domain/format'
import type { DefectView, Point } from '../../domain/types'
import { filterAndSortDefects, readResidentFilters, statusCountsOf, summarizeSpaces, toDefectInput } from './defectFilters'
import { loadHome } from './loadHome'
import { pinsOf } from './pinsOf'
import { RegisterButtons } from './RegisterButtons'

export function FloorplanPage() {
  const api = useApi()
  const act = useAction()
  const isNarrow = useMediaQuery('(max-width: 640px)')
  const [params] = useSearchParams()
  const { search, set } = useListFilters()
  const query = useQuery('floorplan', async (a) => ({ ...(await loadHome(a)), defects: await a.listDefects() }), { keepsPrevious: true })

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isPlacing, setIsPlacing] = useState(() => params.get('place') === '1')
  const [isWholePlan, setIsWholePlan] = useState(false)
  const [isSelectedZoomed, setIsSelectedZoomed] = useState(false)
  const [isSavingPin, setIsSavingPin] = useState(false)
  const [pending, setPending] = useState<{ targetId: string; point: Point } | null>(null)
  const listContainerRef = useRef<HTMLElement>(null)
  const restoreIdRef = useRef<string | null>(null)

  const filters = readResidentFilters(params, 'no')
  const unit = query.data?.unit

  // 목록으로 돌아왔을 때 직전에 보던 항목 위치로 스크롤을 복원한다.
  useEffect(() => {
    if (selectedId || !restoreIdRef.current) return
    const targetId = restoreIdRef.current
    restoreIdRef.current = null
    const container = listContainerRef.current
    if (!container) return
    const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(targetId) : targetId.replace(/["\\]/g, '\\$&')
    const row = container.querySelector<HTMLElement>(`[data-defect-id="${escaped}"]`)
    row?.scrollIntoView?.({ block: 'center' })
  }, [selectedId])

  const openDetail = (id: string) => {
    restoreIdRef.current = id
    setPending(null)
    setSelectedId(id)
  }

  const returnToList = () => {
    setIsPlacing(false)
    setPending(null)
    setIsSelectedZoomed(false)
    setSelectedId(null)
  }

  return (
    <Page
      title="우리 집 도면"
      description={unit ? `${unitName(unit)} · ${unit.planType ?? '타입 미정'}` : undefined}
      actions={unit && <RegisterButtons />}
    >
      <QueryView query={query}>
        {({ plan, defects }) => {
          if (!plan) {
            return (
              <EmptyState
                headingLevel={2}
                title="아직 도면이 없습니다"
                description="평면 타입이 정해지고 도면이 등록되면 여기에 보입니다."
              />
            )
          }

          const counts = statusCountsOf(defects)
          const spaceCounts = new Map(summarizeSpaces(defects).map((entry) => [entry.space, entry.total]))
          const allSpaceNames = [...new Set([...plan.rooms.map((room) => room.name), ...defects.map((d) => d.space)])].toSorted((a, b) =>
            a.localeCompare(b, 'ko'),
          )
          const spaceOptions = allSpaceNames.map((name) => ({
            value: name,
            label: spaceCounts.has(name) ? `${name} (${spaceCounts.get(name)})` : name,
          }))
          const unplacedTotal = defects.filter((d) => !d.pin).length
          const shown = filterAndSortDefects(defects, filters)
          const editableShown = shown.filter((d) => d.canEdit)
          const unplacedShown = shown.filter((d) => !d.pin)
          const unplacedEditable = editableShown.filter((d) => !d.pin)
          const shownPins = pinsOf(shown)

          const directSelected = shown.find((d) => d.id === selectedId) ?? null
          const activeTarget: DefectView | null = isPlacing
            ? (directSelected?.canEdit ? directSelected : (unplacedEditable[0] ?? editableShown[0] ?? null))
            : directSelected
          const activeId = activeTarget?.id ?? null
          const currentIndex = activeTarget ? shown.findIndex((d) => d.id === activeTarget.id) : -1
          const prevDefect = currentIndex > 0 ? shown[currentIndex - 1] : null
          const nextDefect = currentIndex >= 0 && currentIndex < shown.length - 1 ? shown[currentIndex + 1] : null

          const hasRoom = (name: string | null | undefined): name is string =>
            Boolean(name && plan.rooms.some((room) => room.name === name))
          const candidateZoomRoom = isPlacing
            ? (hasRoom(activeTarget?.space) ? activeTarget.space : hasRoom(filters.space) ? filters.space : undefined)
            : hasRoom(filters.space)
              ? filters.space
              : isSelectedZoomed && hasRoom(activeTarget?.space)
                ? activeTarget.space
                : undefined
          const isZoomed = Boolean(candidateZoomRoom && !isWholePlan)
          const selectedRoom = isPlacing
            ? (hasRoom(activeTarget?.space) ? activeTarget.space : filters.space ?? undefined)
            : (filters.space ?? (hasRoom(activeTarget?.space) ? activeTarget.space : undefined))
          const canZoomSelectedRoom = Boolean(!isPlacing && !filters.space && hasRoom(activeTarget?.space))

          const startQuickPlace = (target?: DefectView | null, filterUnplaced = false) => {
            if (filterUnplaced) set({ pin: 'unplaced' })
            if (target) {
              restoreIdRef.current = target.id
              setSelectedId(target.id)
            }
            setPending(null)
            setIsWholePlan(false)
            setIsPlacing(true)
          }

          const stopPlacing = () => {
            setPending(null)
            setIsPlacing(false)
          }

          const pendingPin = isPlacing && activeId && pending?.targetId === activeId ? pending.point : null
          const floorPins = isPlacing && pendingPin && activeId ? shownPins.filter((pin) => pin.id !== activeId) : shownPins

          const skipPlacingTarget = () => {
            if (!activeTarget) return
            const pool = unplacedEditable.length > 1 ? unplacedEditable : editableShown
            if (pool.length <= 1) return
            const index = pool.findIndex((d) => d.id === activeTarget.id)
            const next = pool[(index + 1) % pool.length]
            setPending(null)
            setIsWholePlan(false)
            openDetail(next.id)
          }

          const confirmPin = async () => {
            if (!activeTarget || !activeTarget.canEdit || !pendingPin || isSavingPin) return
            setIsSavingPin(true)
            const target = activeTarget
            const point = pendingPin
            const remainingUnplaced = unplacedEditable.filter((d) => d.id !== target.id)
            const ok = await act(
              () => api.updateDefect(target.id, toDefectInput(target, { pin: point })),
              `${target.no}번 위치를 저장했습니다.`,
            )
            setIsSavingPin(false)
            if (!ok) return
            setPending(null)

            if (remainingUnplaced.length > 0) {
              const currentPos = unplacedEditable.findIndex((d) => d.id === target.id)
              const nextTarget =
                unplacedEditable.slice(currentPos + 1).find((d) => d.id !== target.id) ?? remainingUnplaced[0]
              setIsWholePlan(false)
              openDetail(nextTarget.id)
            } else {
              setIsPlacing(false)
              if (filters.unplacedOnly) {
                set({ pin: null })
                setSelectedId(target.id)
              }
            }
            query.reload()
          }

          return (
            <VStack gap={4}>
              <HStack gap={3} wrap="wrap" vAlign="center" hAlign="between">
                <HStack gap={3} wrap="wrap" vAlign="center">
                  <StatusFilter
                    value={filters.status}
                    counts={counts}
                    onChange={(next) => set({ status: next === 'all' ? null : next })}
                  />
                  <Selector
                    label="공간"
                    isLabelHidden
                    hasClear
                    placeholder="모든 공간"
                    width={isNarrow ? '100%' : 190}
                    options={spaceOptions}
                    value={filters.space}
                    onChange={(next) => {
                      setIsWholePlan(false)
                      set({ space: next })
                    }}
                  />
                </HStack>
                <HStack gap={2} wrap="wrap" vAlign="center">
                  {unplacedTotal > 0 && (
                    <ToggleButton
                      label={`미표시만 ${unplacedTotal}`}
                      size="sm"
                      isPressed={filters.unplacedOnly}
                      onPressedChange={(on) => set({ pin: on ? 'unplaced' : null })}
                    />
                  )}
                  <Button
                    label={filters.sort === 'no' ? '정렬: 번호순' : '정렬: 최신순'}
                    size="sm"
                    variant="ghost"
                    onClick={() => set({ sort: filters.sort === 'no' ? 'newest' : 'no' })}
                  />
                  {editableShown.length > 0 && (
                    <ToggleButton
                      label={isPlacing ? '위치 찍기 중' : '위치 찍기'}
                      size="sm"
                      isPressed={isPlacing}
                      onPressedChange={(on) => {
                        if (on) startQuickPlace(activeTarget ?? unplacedEditable[0] ?? editableShown[0])
                        else stopPlacing()
                      }}
                    />
                  )}
                </HStack>
              </HStack>

              {isPlacing && activeTarget && (
                <Banner
                  status="info"
                  title={
                    pendingPin
                      ? `${activeTarget.no}. ${defectTitle(activeTarget)} 위치를 확인해 주세요`
                      : `${activeTarget.no}. ${defectTitle(activeTarget)} 위치를 도면에서 눌러 주세요`
                  }
                  description={
                    pendingPin
                      ? "파란 핀을 끌거나 다른 곳을 눌러 미세 조정한 뒤 '이 위치 저장'을 눌러 확정하세요."
                      : unplacedEditable.length > 0
                        ? `도면을 눌러 미리 표시하고, 확인 뒤 저장하면 다음 미표시 하자로 넘어갑니다. (남은 미표시 ${unplacedEditable.length}건)`
                        : "도면을 눌러 위치를 미리 확인한 뒤 '이 위치 저장'을 눌러 확정하세요."
                  }
                  endContent={
                    <HStack gap={2} wrap="wrap">
                      {pendingPin && (
                        <>
                          <Button label="이 위치 저장" size="sm" variant="primary" isLoading={isSavingPin} onClick={() => void confirmPin()} />
                          <Button label="다시 찍기" size="sm" variant="secondary" isDisabled={isSavingPin} onClick={() => setPending(null)} />
                        </>
                      )}
                      {(unplacedEditable.length > 1 || editableShown.length > 1) && (
                        <Button label="건너뛰기" size="sm" variant="secondary" isDisabled={isSavingPin} onClick={skipPlacingTarget} />
                      )}
                      <Button label="종료" size="sm" variant="ghost" isDisabled={isSavingPin} onClick={stopPlacing} />
                    </HStack>
                  }
                />
              )}

              <Grid columns={{ minWidth: 320, max: 2 }} gap={5}>
                <VStack gap={2} className="floorplan-sticky-col">
                  <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                    {shownPins.length > 0 || isPlacing ? (
                      <StatusLegend />
                    ) : (
                      <Text type="supporting">도면에 표시된 하자가 없습니다.</Text>
                    )}
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      {isZoomed && (
                        <>
                          <Text type="supporting" weight="medium">
                            확대: {candidateZoomRoom}
                          </Text>
                          <Button
                            label="전체 도면 보기"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              if (filters.space && !isPlacing) set({ space: null })
                              else setIsWholePlan(true)
                            }}
                          />
                        </>
                      )}
                      {!isZoomed && candidateZoomRoom && (
                        <Button label={`${candidateZoomRoom} 확대`} size="sm" variant="ghost" onClick={() => setIsWholePlan(false)} />
                      )}
                      {canZoomSelectedRoom && !isZoomed && (
                        <Button
                          label={`${activeTarget!.space} 확대`}
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setIsWholePlan(false)
                            setIsSelectedZoomed(true)
                          }}
                        />
                      )}
                    </HStack>
                  </HStack>

                  <Card padding={0}>
                    <FloorPlan
                      plan={plan}
                      mirrored={unit?.mirrored ?? false}
                      pins={floorPins}
                      draftPin={pendingPin}
                      draftPinLabel={activeTarget ? `${activeTarget.no}번 표시할 위치` : '표시할 위치'}
                      previousPin={isPlacing && pendingPin ? activeTarget?.pin ?? null : null}
                      selectedPinId={activeId}
                      selectedRoom={selectedRoom}
                      isZoomed={isZoomed}
                      overlapMode={isPlacing ? 'none' : 'cluster'}
                      hasZoomControls
                      onPick={
                        isPlacing && activeTarget?.canEdit
                          ? (point) => setPending({ targetId: activeTarget.id, point })
                          : undefined
                      }
                      onPinClick={isPlacing ? undefined : openDetail}
                      onRoomClick={
                        isPlacing
                          ? undefined
                          : (roomName) => {
                              setIsWholePlan(false)
                              set({ space: roomName })
                            }
                      }
                      label={isPlacing ? '하자 위치를 찍는 도면' : '하자 위치가 표시된 도면'}
                    />
                  </Card>

                  {isPlacing && activeTarget?.canEdit && pendingPin && (
                    <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                      <Text type="supporting" color="secondary">
                        파란 핀을 끌어서 위치를 더 정밀하게 맞출 수 있습니다.
                      </Text>
                      <HStack gap={2} wrap="wrap">
                        <Button label="다시 찍기" size="sm" variant="secondary" isDisabled={isSavingPin} onClick={() => setPending(null)} />
                        <Button label="이 위치 저장" size="sm" variant="primary" isLoading={isSavingPin} onClick={() => void confirmPin()} />
                      </HStack>
                    </HStack>
                  )}

                  <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                    {unplacedShown.length > 0 ? (
                      <Text type="supporting">도면에 표시하지 않은 하자가 {unplacedShown.length}건 있습니다.</Text>
                    ) : (
                      <Text type="supporting">
                        {filters.space
                          ? `${filters.space}의 하자 ${shown.length}건을 보고 있습니다.`
                          : '방을 누르면 그 공간으로 확대됩니다.'}
                      </Text>
                    )}
                    <HStack gap={2} wrap="wrap">
                      {!isPlacing && unplacedEditable.length > 0 && (
                        <Button
                          label="미표시 위치 찍기"
                          size="sm"
                          variant="permission"
                          onClick={() => startQuickPlace(unplacedEditable[0], false)}
                        />
                      )}
                      {filters.space && (
                        <Button
                          label={`${filters.space} 하자 등록`}
                          size="sm"
                          variant="ghost"
                          href={`${paths.defectNew}?space=${encodeURIComponent(filters.space)}`}
                        />
                      )}
                    </HStack>
                  </HStack>
                </VStack>

                {activeTarget ? (
                  <VStack gap={3}>
                    {shown.length > 1 && (
                      <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                        <Button
                          label={prevDefect ? `이전 (${prevDefect.no}번)` : '이전'}
                          size="sm"
                          variant="secondary"
                          icon={<Icon icon="chevronLeft" size="sm" />}
                          isDisabled={!prevDefect}
                          onClick={() => prevDefect && openDetail(prevDefect.id)}
                        />
                        <Text type="supporting" hasTabularNumbers>
                          {currentIndex + 1} / {shown.length}
                        </Text>
                        <Button
                          label={nextDefect ? `다음 (${nextDefect.no}번)` : '다음'}
                          size="sm"
                          variant="secondary"
                          endContent={<Icon icon="chevronRight" size="sm" />}
                          isDisabled={!nextDefect}
                          onClick={() => nextDefect && openDetail(nextDefect.id)}
                        />
                      </HStack>
                    )}
                    <Heading level={2}>
                      {activeTarget.no}. {defectTitle(activeTarget)}
                    </Heading>
                    <HStack gap={3} vAlign="center" wrap="wrap">
                      <StatusLabel status={activeTarget.status} />
                      {!activeTarget.pin && (
                        <Text type="supporting" color="accent" weight="medium">
                          도면 미표시
                        </Text>
                      )}
                    </HStack>
                    <Text>{activeTarget.note || '설명이 없습니다.'}</Text>
                    {activeTarget.photos.length > 0 && (
                      <Grid columns={2} gap={2}>
                        {activeTarget.photos.slice(0, 2).map((photo) => (
                          <Photo key={photo.id} photo={photo} alt={photoKindLabel[photo.kind]} caption={photoKindLabel[photo.kind]} />
                        ))}
                      </Grid>
                    )}
                    {activeTarget.photos.length > 2 && <Text type="supporting">사진 {activeTarget.photos.length - 2}장 더 있음</Text>}
                    <HStack gap={2} wrap="wrap">
                      <Button label="자세히 보기" variant="primary" href={`${paths.defect(activeTarget.id)}${search}`} />
                      {activeTarget.canEdit && !isPlacing && (
                        <Button
                          label={activeTarget.pin ? '위치 옮기기' : '도면에 위치 찍기'}
                          variant="permission"
                          onClick={() => startQuickPlace(activeTarget)}
                        />
                      )}
                      <Button label="목록으로" variant="ghost" onClick={returnToList} />
                    </HStack>
                  </VStack>
                ) : shown.length === 0 ? (
                  <EmptyState
                    headingLevel={2}
                    title={defects.length ? '조건에 맞는 하자가 없습니다' : '아직 등록한 하자가 없습니다'}
                    description={
                      defects.length
                        ? '다른 상태나 공간을 선택하거나 필터를 풀어 보세요.'
                        : '하자를 등록하면 도면에서 위치별로 확인할 수 있습니다.'
                    }
                    actions={
                      filters.status !== 'all' || filters.space || filters.unplacedOnly ? (
                        <Button label="필터 초기화" onClick={() => set({ status: null, space: null, pin: null })} />
                      ) : undefined
                    }
                  />
                ) : (
                  <VStack ref={listContainerRef}>
                    <List hasDividers edge="flush" header={`총 ${shown.length}건 · 도면 번호나 목록을 누르면 내용과 사진이 나옵니다`}>
                      {shown.map((d) => (
                        <ListItem
                          key={d.id}
                          data-defect-id={d.id}
                          label={`${d.no}. ${defectTitle(d)}`}
                          endContent={
                            <HStack gap={2} vAlign="center">
                              {!d.pin && (
                                <Text type="supporting" color="accent">
                                  미표시
                                </Text>
                              )}
                              <StatusLabel status={d.status} isDecorative />
                            </HStack>
                          }
                          onClick={() => openDetail(d.id)}
                        />
                      ))}
                    </List>
                  </VStack>
                )}
              </Grid>
            </VStack>
          )
        }}
      </QueryView>
    </Page>
  )
}
