import { Divider } from '@astryxdesign/core/Divider'
import { ArrowDown, ArrowUp, MapPin, MapPinPlus } from 'lucide-react'
import { ResidentFilters, SortButton } from '../../components/ResidentFilters'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Icon } from '@astryxdesign/core/Icon'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useApi, useQuery } from '../../api/context'
import { paths } from '../../app/paths'
import { FloorPlan } from '../../components/FloorPlan'
import { StatusLabel, UnplacedLabel } from '../../components/labels'
import { Page, QueryView } from '../../components/Page'
import { Photo } from '../../components/Photo'
import { StatusLegend } from '../../components/StatusLegend'
import { useAction } from '../../components/useAction'
import { useListFilters } from '../../components/useListFilters'
import { defectTitle, photoKindLabel, unitName } from '../../domain/format'
import type { DefectView, Point } from '../../domain/types'
import { filterAndSortDefects, readResidentFilters, statusCountsOf, summarizeSpaces, toDefectInput } from './defectFilters'
import { loadHome } from './loadHome'
import { pinsOf } from './pinsOf'
import { RegisterButtons } from './RegisterButtons'

function jumpTo(element: HTMLElement | null) {
  element?.focus({ preventScroll: true })
  element?.scrollIntoView?.({ block: 'start' })
}

export function FloorplanPage() {
  const api = useApi()
  const act = useAction()
  const isNarrow = useMediaQuery('(max-width: 48em)')
  const isCompactList = useMediaQuery('(max-width: 60em)')
  const [params] = useSearchParams()
  const { search, set } = useListFilters()
  const query = useQuery('floorplan', async (a) => ({ ...(await loadHome(a)), defects: await a.listDefects() }), { keepsPrevious: true })

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isPlacing, setIsPlacing] = useState(() => params.get('place') === '1')
  const [isWholePlan, setIsWholePlan] = useState(false)
  const [isSelectedZoomed, setIsSelectedZoomed] = useState(false)
  const [isSavingPin, setIsSavingPin] = useState(false)
  const [pending, setPending] = useState<{ targetId: string; point: Point } | null>(null)
  const mapRef = useRef<HTMLElement>(null)

  const listContainerRef = useRef<HTMLElement>(null)
  const restoreIdRef = useRef<string | null>(null)

  const filters = readResidentFilters(params, 'no')
  const unit = query.data?.unit

  // 편집 안내가 렌더링된 후에 이동해야 대상 번호와 종료 버튼까지 함께 보인다.
  useEffect(() => {
    if (isNarrow && isPlacing && query.data) jumpTo(mapRef.current)
  }, [isNarrow, isPlacing, selectedId, query.data])

  // 목록으로 돌아왔을 때 직전에 보던 항목 위치로 스크롤을 복원한다.
  useEffect(() => {
    if (selectedId || !restoreIdRef.current) return
    const targetId = restoreIdRef.current
    restoreIdRef.current = null
    const container = listContainerRef.current
    if (!container) return
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(targetId) : targetId.replace(/["\\]/g, '\\$&')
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
      actions={unit && <RegisterButtons subdued={isPlacing} />}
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
            ? directSelected?.canEdit
              ? directSelected
              : (unplacedEditable[0] ?? editableShown[0] ?? null)
            : directSelected
          const activeId = activeTarget?.id ?? null
          const currentIndex = activeTarget ? shown.findIndex((d) => d.id === activeTarget.id) : -1
          const prevDefect = currentIndex > 0 ? shown[currentIndex - 1] : null
          const nextDefect = currentIndex >= 0 && currentIndex < shown.length - 1 ? shown[currentIndex + 1] : null

          const hasRoom = (name: string | null | undefined): name is string =>
            Boolean(name && plan.rooms.some((room) => room.name === name))
          const candidateZoomRoom = isPlacing
            ? hasRoom(activeTarget?.space)
              ? activeTarget.space
              : hasRoom(filters.space)
                ? filters.space
                : undefined
            : hasRoom(filters.space)
              ? filters.space
              : isSelectedZoomed && hasRoom(activeTarget?.space)
                ? activeTarget.space
                : undefined
          const isZoomed = Boolean(candidateZoomRoom && !isWholePlan)
          const selectedRoom = isPlacing
            ? hasRoom(activeTarget?.space)
              ? activeTarget.space
              : (filters.space ?? undefined)
            : (filters.space ?? (hasRoom(activeTarget?.space) ? activeTarget.space : undefined))
          const canZoomSelectedRoom = Boolean(!isPlacing && !filters.space && hasRoom(activeTarget?.space))

          const startQuickPlace = (target?: DefectView | null) => {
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
              const nextTarget = unplacedEditable.slice(currentPos + 1).find((d) => d.id !== target.id) ?? remainingUnplaced[0]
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

          const placingActions = activeTarget ? (
            <HStack gap={2} wrap="wrap">
              {(unplacedEditable.length > 1 || editableShown.length > 1) && (
                <Button label="건너뛰기" size="sm" variant="secondary" isDisabled={isSavingPin} onClick={skipPlacingTarget} />
              )}
              <Button label="종료" size="sm" variant="ghost" isDisabled={isSavingPin} onClick={stopPlacing} />
            </HStack>
          ) : null

          return (
            <VStack gap={3}>
              <VStack className="resident-surface" padding={isNarrow ? 3 : 4}>
                <ResidentFilters
                  filters={filters}
                  counts={counts}
                  spaces={spaceOptions}
                  unplaced={unplacedTotal}
                  onSpaceChange={() => setIsWholePlan(false)}
                />
              </VStack>

              <Grid className="floorplan-layout" gap={4}>
                <VStack
                  gap={3}
                  padding={isNarrow ? 3 : 4}
                  ref={mapRef}
                  style={{ minWidth: 0 }}
                  tabIndex={-1}
                  aria-label="도면"
                  role="region"
                  className={isNarrow ? 'resident-surface floorplan-region' : 'resident-surface floorplan-sticky-col floorplan-region'}
                >
                  {isPlacing && !activeTarget && (
                    <Banner
                      status="info"
                      title="현재 조건에서 위치를 찍을 수 있는 하자가 없습니다"
                      endContent={<Button label="종료" size="sm" variant="ghost" onClick={stopPlacing} />}
                    />
                  )}
                  {isPlacing && activeTarget && (
                    <VStack gap={2}>
                      <Banner
                        status="info"
                        title={
                          pendingPin
                            ? `${activeTarget.no}. ${defectTitle(activeTarget)} 위치를 확인해 주세요`
                            : `${activeTarget.no}. ${defectTitle(activeTarget)} 위치를 도면에서 눌러 주세요`
                        }
                        description={
                          pendingPin
                            ? '핀을 끌거나 도면을 다시 눌러 위치를 조정하세요.'
                            : unplacedEditable.length > 0
                              ? `저장하면 다음 하자로 넘어갑니다. 남은 미표시 ${unplacedEditable.length}건`
                              : "도면을 눌러 위치를 미리 확인한 뒤 '이 위치 저장'을 눌러 확정하세요."
                        }
                        endContent={!isNarrow ? placingActions : undefined}
                      />
                      {isNarrow && <HStack hAlign="end">{placingActions}</HStack>}
                    </VStack>
                  )}

                  <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                    {shownPins.length > 0 || isPlacing ? (
                      <StatusLegend compact />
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

                  <VStack style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-element)', overflow: 'hidden' }}>
                    <FloorPlan
                      plan={plan}
                      mirrored={unit?.mirrored ?? false}
                      pins={floorPins}
                      draftPin={pendingPin}
                      draftPinLabel={activeTarget ? `${activeTarget.no}번 표시할 위치` : '표시할 위치'}
                      previousPin={isPlacing && pendingPin ? (activeTarget?.pin ?? null) : null}
                      selectedPinId={activeId}
                      selectedRoom={selectedRoom}
                      isZoomed={isZoomed}
                      overlapMode={isPlacing ? 'none' : 'cluster'}
                      hasZoomControls
                      onPick={
                        isPlacing && activeTarget?.canEdit && !isSavingPin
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
                  </VStack>

                  {isPlacing && activeTarget?.canEdit && pendingPin && (
                    <Grid columns={2} gap={2}>
                      <Button label="다시 찍기" size="lg" variant="secondary" isDisabled={isSavingPin} onClick={() => setPending(null)} />
                      <Button label="이 위치 저장" size="lg" variant="primary" isLoading={isSavingPin} onClick={() => void confirmPin()} />
                    </Grid>
                  )}

                  <Divider />

                  <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                    <VStack gap={0.5}>
                      <Text type="supporting" weight="medium" color="primary" hasTabularNumbers>
                        표시 {shownPins.length}건 · 미표시 {unplacedShown.length}건
                      </Text>
                      {!isPlacing && !isZoomed && (
                        <Text type="supporting" color="secondary">
                          {filters.space ? `${filters.space} 하자 ${shown.length}건` : '방을 누르면 그 공간으로 확대됩니다.'}
                        </Text>
                      )}
                    </VStack>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      {!isPlacing && !activeTarget && unplacedEditable.length > 0 && (
                        <Button
                          label="미표시 위치 찍기"
                          icon={<Icon icon={MapPinPlus} size="sm" />}
                          variant="soft"
                          size="md"
                          onClick={() => startQuickPlace(unplacedEditable[0])}
                        />
                      )}
                      {!isPlacing && !activeTarget && unplacedEditable.length === 0 && editableShown.length > 0 && (
                        <Button
                          label="위치 찍기"
                          icon={<Icon icon={MapPinPlus} size="sm" />}
                          variant="secondary"
                          size="md"
                          onClick={() => startQuickPlace(editableShown[0])}
                        />
                      )}
                      {!isPlacing && filters.space && (
                        <Button
                          label={`${filters.space} 하자 등록`}
                          size="md"
                          variant="ghost"
                          href={`${paths.defectNew}?space=${encodeURIComponent(filters.space)}`}
                        />
                      )}
                      {!isPlacing && isNarrow && !activeTarget && shown.length > 0 && (
                        <Button
                          variant="ghost"
                          size="md"
                          icon={<Icon icon={ArrowDown} size="sm" />}
                          label="목록으로 이동"
                          onClick={() => jumpTo(listContainerRef.current)}
                        />
                      )}
                    </HStack>
                  </HStack>
                </VStack>

                {activeTarget ? (
                  <VStack gap={3} padding={isNarrow ? 3 : 4} className="resident-surface" style={{ minWidth: 0 }}>
                    <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                      <Button
                        label="목록으로"
                        size="sm"
                        variant="ghost"
                        icon={<Icon icon="chevronLeft" size="sm" />}
                        isDisabled={isSavingPin}
                        onClick={returnToList}
                      />
                      {shown.length > 1 && (
                        <HStack gap={1.5} vAlign="center">
                          <Button
                            label={prevDefect ? `이전 (${prevDefect.no}번)` : '이전'}
                            size="sm"
                            variant="secondary"
                            icon={<Icon icon="chevronLeft" size="sm" />}
                            isDisabled={!prevDefect || isSavingPin}
                            onClick={() => prevDefect && openDetail(prevDefect.id)}
                          />
                          <Text type="supporting" color="secondary" hasTabularNumbers>
                            {currentIndex + 1} / {shown.length}
                          </Text>
                          <Button
                            label={nextDefect ? `다음 (${nextDefect.no}번)` : '다음'}
                            size="sm"
                            variant="secondary"
                            endContent={<Icon icon="chevronRight" size="sm" />}
                            isDisabled={!nextDefect || isSavingPin}
                            onClick={() => nextDefect && openDetail(nextDefect.id)}
                          />
                        </HStack>
                      )}
                    </HStack>
                    <Divider />
                    <VStack gap={1.5}>
                      <Heading level={2}>
                        <Text as="span" color="secondary" hasTabularNumbers>
                          {activeTarget.no}.
                        </Text>{' '}
                        {defectTitle(activeTarget)}
                      </Heading>
                      <HStack gap={3} vAlign="center" wrap="wrap">
                        <StatusLabel status={activeTarget.status} />
                        {!activeTarget.pin && <UnplacedLabel />}
                      </HStack>
                    </VStack>
                    <Text color="primary">{activeTarget.note || '설명이 없습니다.'}</Text>
                    {activeTarget.photos.length > 0 && (
                      <Grid columns={2} gap={2}>
                        {activeTarget.photos.slice(0, 2).map((photo) => (
                          <Photo key={photo.id} photo={photo} alt={photoKindLabel[photo.kind]} caption={photoKindLabel[photo.kind]} />
                        ))}
                      </Grid>
                    )}
                    {activeTarget.photos.length > 2 && <Text type="supporting">사진 {activeTarget.photos.length - 2}장 더 있음</Text>}
                    <HStack gap={3} vAlign="center" wrap="wrap" paddingBlockStart={1}>
                      {activeTarget.canEdit && !isPlacing && (
                        <Button
                          label={activeTarget.pin ? '위치 옮기기' : '이 항목 위치 찍기'}
                          icon={<Icon icon={MapPin} size="sm" />}
                          variant="soft"
                          size="md"
                          onClick={() => startQuickPlace(activeTarget)}
                        />
                      )}
                      <Link href={`${paths.defect(activeTarget.id)}${search}`} className="standalone-link">
                        자세히 보기
                        <Icon icon="chevronRight" size="sm" color="inherit" />
                      </Link>
                    </HStack>
                  </VStack>
                ) : shown.length === 0 ? (
                  <VStack className="resident-surface" padding={isNarrow ? 3 : 4} style={{ minWidth: 0 }}>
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
                          <Button label="필터 초기화" variant="soft" onClick={() => set({ status: null, space: null, pin: null })} />
                        ) : undefined
                      }
                    />
                  </VStack>
                ) : (
                  <VStack
                    style={{ minWidth: 0 }}
                    padding={isNarrow ? 3 : 4}
                    ref={listContainerRef}
                    tabIndex={-1}
                    role="region"
                    aria-label="하자 목록"
                    className="resident-surface"
                    gap={2}
                  >
                    <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                      <Heading level={2}>총 {shown.length}건</Heading>
                      <HStack gap={1} vAlign="center" wrap="wrap">
                        {isNarrow && (
                          <Button
                            label="도면으로 이동"
                            icon={<Icon icon={ArrowUp} size="sm" />}
                            size="md"
                            variant="ghost"
                            onClick={() => jumpTo(mapRef.current)}
                          />
                        )}
                        <SortButton sort={filters.sort} />
                      </HStack>
                    </HStack>
                    <Text type="supporting" color="secondary">
                      도면 번호나 목록을 누르면 내용과 사진이 나옵니다.
                    </Text>
                    <List hasDividers edge="flush">
                      {shown.map((d) => (
                        <ListItem
                          key={d.id}
                          data-defect-id={d.id}
                          label={
                            <Text weight="medium">
                              <Text as="span" color="secondary" hasTabularNumbers>
                                {d.no}.
                              </Text>{' '}
                              {defectTitle(d)}
                            </Text>
                          }
                          description={isCompactList && !d.pin ? <UnplacedLabel /> : undefined}
                          endContent={
                            <HStack gap={2} vAlign="center">
                              {!isCompactList && !d.pin && <UnplacedLabel />}
                              <StatusLabel status={d.status} isDecorative />
                              <Icon icon="chevronRight" size="sm" color="secondary" />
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
