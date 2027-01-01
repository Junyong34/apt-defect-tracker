import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { DateInput, type DateInputProps } from '@astryxdesign/core/DateInput'
import { Field } from '@astryxdesign/core/Field'
import { FormLayout } from '@astryxdesign/core/FormLayout'
import { Grid } from '@astryxdesign/core/Grid'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Step, Stepper } from '@astryxdesign/core/Stepper'
import { Link } from '@astryxdesign/core/Link'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import { ToggleButton, ToggleButtonGroup } from '@astryxdesign/core/ToggleButton'
import { useFunnel } from '@use-funnel/react-router'
import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { paths } from '../../app/paths'
import { FloorPlan } from '../../components/FloorPlan'
import { Photo } from '../../components/Photo'
import { PickedPhoto } from '../../components/PickedPhoto'
import { PhotoInput } from '../../components/PhotoInput'
import { type Pin } from '../../components/plan'
import { defectTitle, photoKindLabel, shortDate, todayInSeoul } from '../../domain/format'
import {
  COMMON_PLACES,
  OTHER,
  PARTS,
  PART_SYMPTOMS,
  TRADES,
  UNIT_SPACES,
  type DefectInput,
  type Floorplan,
  type Part,
  type PhotoKind,
  type PhotoRef,
  type Point,
  type Scope,
  type Symptom,
} from '../../domain/types'
import { MAX_NOTE, MAX_OTHER } from '../../domain/validate'
import { TermsButton } from '../../help/TermsButton'
import { PageLoading } from '../PageLoading'

/** scope가 null이면 아직 무엇을 올릴지 고르지 않은 것이다. */
type Draft = Omit<DefectInput, 'part' | 'symptom'> & { scope: Scope | null; part: Part | null; symptom: Symptom | null }

/** isBack이면 폼을 열기 전 화면으로 되돌아간다. below는 새 화면에서 뒤로 갔을 때 나올 화면이다. 없으면 폼 자리에 바로 to가 들어간다. */
export type Destination = { to: string; below?: string; isBack?: boolean }

type Props = {
  /** null이면 첫 단계에서 고르게 한다. */
  scope: Scope | null
  /** 공용부에 올릴 때 시설과 타입 중 무엇인지 폼 안에서 고르고 바꿀 수 있는지 */
  canPickScope?: boolean
  plan: Floorplan | null
  mirrored: boolean
  /** 우리 집 평면 타입. 확인되기 전에는 타입 글을 올릴 수 없다. */
  planType?: string | null
  /** 같은 집에 이미 표시된 다른 하자 핀. 겹침을 피하도록 흐리게 참고 표시한다. */
  existingPins?: Pin[]
  initial?: DefectInput
  /** 도면 화면에서 선택한 공간으로 바로 등록할 때 미리 채운다. */
  initialSpace?: string
  initialPhotos?: PhotoRef[]
  /** 사진을 먼저 고르고 들어왔는지. 위치와 내용을 적는 동안 그 사진을 보여준다. */
  isPhotoFirst?: boolean
  submitLabel: string
  /** 저장에 성공하면 옮겨 갈 화면을, 실패하면 null을 돌려준다. */
  onSubmit: (input: DefectInput, scope: Scope) => Promise<Destination | null>
}

const stepKeys = ['where', 'what', 'photos', 'check'] as const
type StepKey = (typeof stepKeys)[number]
const stepLabels: Record<StepKey, string> = { where: '위치', what: '내용', photos: '사진', check: '확인' }
type FunnelSteps = Record<StepKey, { draft?: Draft }>
const UNKNOWN_TRADE = '잘 모름'

const emptyDraft = (): Omit<Draft, 'scope'> => ({
  space: '',
  placeDetail: '',
  part: null,
  partDetail: '',
  symptom: null,
  symptomDetail: '',
  trade: '',
  note: '',
  foundOn: todayInSeoul(),
  pin: null,
  photos: [],
})

type ChoiceProps<T extends string> = {
  label: string
  description?: string
  options: readonly T[]
  value: T | null
  onChange: (value: T) => void
  error?: string
  isRequired?: boolean
}

/** 휴대폰에서 한 번에 누를 수 있게 선택지를 모두 펼쳐 둔다. */
function Choice<T extends string>({ label, description, options, value, onChange, error, isRequired }: ChoiceProps<T>) {
  const id = useId()
  return (
    <Field
      label={label}
      inputID={id}
      isGroupLabel
      description={description}
      isRequired={isRequired}
      // 기본값은 입력칸 하나의 아래에 붙는 모양이라, 여러 줄로 나뉜 버튼에서는 마지막 줄을 덮는다.
      statusVariant="detached"
      status={error ? { type: 'error', message: error } : undefined}
    >
      <ToggleButtonGroup
        label={label}
        size="lg"
        value={value}
        onChange={(next) => typeof next === 'string' && onChange(next as T)}
        style={{ flexWrap: 'wrap' }}
      >
        {options.map((option) => (
          <ToggleButton key={option} label={option} value={option} />
        ))}
      </ToggleButtonGroup>
    </Field>
  )
}

export function DefectForm({ scope: initialScope, canPickScope = false, plan, mirrored, planType, existingPins = [], initial, initialSpace = '', initialPhotos = [], isPhotoFirst = false, submitLabel, onSubmit }: Props) {
  // 단계는 방문 기록에 남겨 휴대폰 뒤로 가기가 이전 단계로 가게 한다.
  const funnel = useFunnel<FunnelSteps>({ id: 'defect', initial: { step: 'where', context: {} }, disableCleanup: true })
  const step = Math.max(0, stepKeys.indexOf(funnel.step))
  const current = stepKeys[step]
  // 쓰던 내용은 여기 두어 앞뒤로 오가도 그대로다. 새로고침하면 방문 기록에 남긴 값에서 이어 쓴다.
  const [draft, setDraft] = useState<Draft>(() => ({ ...emptyDraft(), space: initialSpace, photos: initialPhotos, ...initial, scope: initialScope, ...funnel.context.draft }))
  const { scope } = draft
  const navigate = useNavigate()
  const destination = useRef<Destination>(null)
  const [isLeaving, setIsLeaving] = useState(false)
  const [attempted, setAttempted] = useState(-1)
  const [isSaving, setIsSaving] = useState(false)
  const update = (change: Partial<Draft>) => setDraft((previous) => ({ ...previous, ...change }))
  const isUnit = scope !== 'common'
  const hasRooms = Boolean(plan?.rooms.length)
  // 도면에 방 위치가 없으면 모든 공간에서 고른다. 그렇게 등록한 뒤 도면이 생겨도 원래 고른 이름은 남긴다.
  const spaces = [...new Set([...(plan && hasRooms ? plan.rooms.map((room) => room.name) : UNIT_SPACES), ...(initial ? [initial.space] : [])])]

  // 지금 목록에서 빠진 부위나 증상으로 등록한 글도 고칠 때는 원래 고른 것을 보여준다.
  const parts: Part[] = [...new Set<Part>([...PARTS, ...(initial ? [initial.part] : [])])]
  const symptomsOf = (part: Part): Symptom[] => [...new Set([...PART_SYMPTOMS[part], ...(initial?.part === part ? [initial.symptom] : [])])]

  const needsPlace = scope === 'common' && draft.space === OTHER

  const errors: Record<StepKey, Record<string, string>> = {
    where: {
      scope: scope ? '' : '어디에 있는 하자인지 골라 주세요.',
      space: draft.space ? '' : !isUnit ? '장소를 골라 주세요.' : hasRooms ? '도면을 누르거나 목록에서 공간을 골라 주세요.' : '공간을 골라 주세요.',
      placeDetail: needsPlace && !draft.placeDetail.trim() ? "'기타'를 골랐으면 어디인지 적어 주세요." : '',
    },
    what: {
      part: draft.part ? '' : '부위를 골라 주세요.',
      symptom: draft.symptom ? '' : '증상을 골라 주세요.',
      partDetail: draft.part === OTHER && !draft.partDetail.trim() ? '어느 부위인지 적어 주세요.' : '',
      symptomDetail: draft.symptom === OTHER && !draft.symptomDetail.trim() ? '어떤 증상인지 적어 주세요.' : '',
      foundOn: draft.foundOn ? '' : '점검일을 골라 주세요.',
    },
    photos: {},
    check: {},
  }
  const isBroken = (index: number) => Object.values(errors[stepKeys[index]]).some(Boolean)
  const errorOf = (key: StepKey, field: string) => (attempted >= stepKeys.indexOf(key) ? errors[key][field] || undefined : undefined)

  const moveTo = (next: number) => {
    if (next === step) return
    const visited = funnel.historySteps.slice(0, funnel.index).findLastIndex((entry) => entry.step === stepKeys[next])
    if (next < step && visited !== -1) funnel.history.go(visited - funnel.index)
    else void funnel.history.push(stepKeys[next], { draft })
  }

  const goTo = (next: number) => {
    setAttempted((previous) => Math.max(previous, next - 1))
    const firstBroken = stepKeys.findIndex((_, index) => index < next && isBroken(index))
    moveTo(firstBroken === -1 ? next : firstBroken)
  }

  const pickOnPlan = (point: Point) => {
    if (!plan) return
    update({ pin: point })
  }

  const photoOf = (kind: PhotoKind) => draft.photos.find((photo) => photo.kind === kind)
  // 리포트는 앞의 두 장을 쓰므로 멀리서 찍은 사진을 앞에 둔다.
  const setPhotos = (photos: PhotoRef[]) => {
    const order: PhotoKind[] = ['far', 'near', 'done']
    update({ photos: photos.toSorted((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)) })
  }
  const setPhoto = (kind: PhotoKind, photo: PhotoRef | undefined) => {
    setPhotos([...draft.photos.filter((p) => p !== photoOf(kind)), ...(photo ? [photo] : [])])
  }
  const picked = draft.photos.filter((photo) => photo.kind !== 'done')
  // 칸이 두 개뿐인 화면에서는 같은 종류의 둘째 사진부터 보이지 않으므로 모두 펼쳐 보여준다.
  const isSpread = picked.length > 0 && (isPhotoFirst || new Set(picked.map((photo) => photo.kind)).size < picked.length)

  const submit = async () => {
    const { scope: _, part, symptom, ...rest } = draft
    if (!scope || !part || !symptom) return
    setIsSaving(true)
    destination.current = await onSubmit({ ...rest, part, symptom }, scope)
    setIsSaving(false)
    if (!destination.current) return
    setIsLeaving(true)
    if (funnel.index > 0) funnel.history.go(-funnel.index)
  }

  // 저장한 뒤 방문 기록에 폼이 남으면 뒤로 가서 같은 하자를 또 등록할 수 있다.
  // 첫 단계로 되감고, 그 자리를 목록으로 바꾼 다음 결과 화면을 연다.
  useEffect(() => {
    const target = destination.current
    if (!isLeaving || funnel.index > 0 || !target) return
    destination.current = null
    const leave = async () => {
      if (target.isBack) return navigate(-1)
      if (target.below) await navigate(target.below, { replace: true })
      await navigate(target.to, { replace: !target.below })
    }
    void leave()
  }, [isLeaving, funnel.index, navigate])

  if (isLeaving) return <PageLoading />

  return (
    <VStack gap={5}>
      <Stepper activeStep={step} onStepClick={goTo} indicatorPosition="on-track" label="등록 단계">
        {stepKeys.map((key, index) => (
          <Step key={key} step={index} label={stepLabels[key]} status={attempted >= index && isBroken(index) ? 'error' : undefined} />
        ))}
      </Stepper>

      {isPhotoFirst && (current === 'where' || current === 'what') && (
        <Grid columns={4} gap={2}>
          {picked.map((photo) => (
            <Photo key={photo.id} photo={photo} alt="고른 사진" />
          ))}
        </Grid>
      )}

      {current === 'where' && (
        <FormLayout defaultOptionality="optional">
          <Heading level={2}>{isUnit || canPickScope ? '어디에 있는 하자인가요?' : '공용부 어디인가요?'}</Heading>
          {canPickScope && (
            <VStack gap={3}>
              <RadioList
                label="올릴 하자"
                isRequired
                value={scope ?? ''}
                onChange={(next: string) => (next === 'common' || next === 'type') && next !== scope && update({ scope: next, space: '', placeDetail: '', pin: null })}
                status={errorOf('where', 'scope') ? { type: 'error', message: errorOf('where', 'scope') } : undefined}
              >
                <RadioListItem
                  value="common"
                  label="함께 쓰는 아파트 시설"
                  description="주차장, 엘리베이터, 계단 같은 곳입니다. 승인되면 모든 입주민이 봅니다."
                />
                <RadioListItem
                  value="type"
                  label={planType ? `집 안 (${planType} 타입 이웃과 비교)` : '집 안 (같은 타입 이웃과 비교)'}
                  description={
                    planType ? `이웃집에도 있는지 물어봅니다. 승인되면 ${planType} 타입 입주민만 봅니다.` : '관리자가 호수와 평면 타입을 확인하면 올릴 수 있습니다.'
                  }
                  isDisabled={!planType}
                />
              </RadioList>
              {planType && (
                <Text color="secondary">
                  이웃에게 보이지 않고 우리 집 기록으로만 남기려면 <Link href={paths.defectNew}>우리 집 하자로 등록</Link>하세요.
                </Text>
              )}
            </VStack>
          )}
          {scope && isUnit && plan && (
            <VStack gap={2}>
              <Text color="secondary">
                {hasRooms && !draft.space
                  ? '1단계: 먼저 도면이나 아래 목록에서 방을 고르세요. 고른 방이 확대됩니다.'
                  : draft.pin
                    ? '표시한 핀을 끌거나 다른 곳을 눌러 위치를 미세 조정할 수 있습니다.'
                    : hasRooms
                      ? `2단계: 확대된 ${draft.space} 안에서 하자가 있는 곳을 눌러 표시하세요.`
                      : '도면을 확대해 하자가 있는 곳을 눌러 표시하세요. 공간은 아래 목록에서 골라 주세요.'}
              </Text>
              <Card padding={0}>
                <FloorPlan
                  plan={plan}
                  mirrored={mirrored}
                  label={hasRooms && !draft.space ? '방을 고르는 도면' : '하자 위치를 고르는 도면'}
                  selectedRoom={draft.space}
                  isZoomed={hasRooms && draft.space !== ''}
                  referencePins={existingPins}
                  draftPin={draft.pin}
                  draftPinLabel={draft.space ? `${draft.space} 하자 위치` : '새 하자 위치'}
                  onRoomClick={hasRooms && !draft.space ? (roomName) => update({ space: roomName, pin: null }) : undefined}
                  onPick={!hasRooms || draft.space !== '' ? pickOnPlan : undefined}
                  hasZoomControls
                />
              </Card>
              {(draft.pin || (hasRooms && draft.space)) && (
                <HStack gap={2} wrap="wrap">
                  {draft.pin && <Button label="표시 지우기" size="sm" variant="secondary" onClick={() => update({ pin: null })} />}
                  {hasRooms && draft.space && (
                    <Button label="다른 방 고르기" size="sm" variant="ghost" onClick={() => update({ space: '', pin: null })} />
                  )}
                </HStack>
              )}
            </VStack>
          )}
          {scope && (isUnit ? (
            <Selector
              label="공간"
              isRequired
              size="lg"
              presentation="adaptive"
              placeholder="목록에서 고르기"
              options={spaces}
              value={draft.space || undefined}
              onChange={(space) => {
                const next = space ?? ''
                update({ space: next, ...(hasRooms && next !== draft.space && { pin: null }) })
              }}
              status={errorOf('where', 'space') ? { type: 'error', message: errorOf('where', 'space') } : undefined}
            />
          ) : (
            <>
              <Choice
                label="장소"
                isRequired
                options={COMMON_PLACES}
                value={COMMON_PLACES.find((place) => place === draft.space) ?? null}
                onChange={(space) => update({ space })}
                error={errorOf('where', 'space')}
              />
              <TextInput
                label="자세한 위치"
                isRequired={needsPlace}
                size="lg"
                placeholder="예: 101동 3층 계단참"
                value={draft.placeDetail}
                onChange={(placeDetail) => update({ placeDetail: placeDetail.slice(0, 60) })}
                status={errorOf('where', 'placeDetail') ? { type: 'error', message: errorOf('where', 'placeDetail') } : undefined}
              />
            </>
          ))}
        </FormLayout>
      )}

      {current === 'what' && (
        <FormLayout defaultOptionality="optional">
          <HStack gap={3} vAlign="center">
            <Heading level={2}>어떤 하자인가요?</Heading>
            <TermsButton />
          </HStack>
          <Choice
            label="부위"
            isRequired
            options={parts}
            value={draft.part}
            onChange={(part) =>
              update({
                part,
                symptom: draft.symptom && symptomsOf(part).includes(draft.symptom) ? draft.symptom : null,
                trade: TRADES[part].includes(draft.trade) ? draft.trade : '',
              })
            }
            error={errorOf('what', 'part')}
          />
          {draft.part === OTHER && (
            <TextInput
              label="부위 직접 입력"
              isRequired
              size="lg"
              placeholder="예: 빨래 건조대"
              value={draft.partDetail}
              onChange={(partDetail) => update({ partDetail: partDetail.slice(0, MAX_OTHER) })}
              status={errorOf('what', 'partDetail') ? { type: 'error', message: errorOf('what', 'partDetail') } : undefined}
            />
          )}
          {draft.part ? (
            <Choice
              label="증상"
              isRequired
              options={symptomsOf(draft.part)}
              value={draft.symptom}
              onChange={(symptom) => update({ symptom })}
              error={errorOf('what', 'symptom')}
            />
          ) : (
            <Text color="secondary">부위를 고르면 증상이 나옵니다.</Text>
          )}
          {draft.part && draft.symptom === OTHER && (
            <TextInput
              label="증상 직접 입력"
              isRequired
              size="lg"
              placeholder="예: 커버 누락"
              value={draft.symptomDetail}
              onChange={(symptomDetail) => update({ symptomDetail: symptomDetail.slice(0, MAX_OTHER) })}
              status={errorOf('what', 'symptomDetail') ? { type: 'error', message: errorOf('what', 'symptomDetail') } : undefined}
            />
          )}
          {draft.part && (
            <Choice
              label="공종"
              description="어느 작업에서 생긴 하자인지입니다. 확실하지 않으면 '잘 모름'으로 두세요."
              options={[...TRADES[draft.part], UNKNOWN_TRADE]}
              value={draft.trade || UNKNOWN_TRADE}
              onChange={(trade) => update({ trade: trade === UNKNOWN_TRADE ? '' : trade })}
            />
          )}
          <TextArea
            label="설명"
            placeholder="예: 창가 쪽 벽지 이음매가 손바닥만큼 떠 있음"
            rows={3}
            value={draft.note}
            onChange={(note) => update({ note: note.slice(0, MAX_NOTE) })}
          />
          <DateInput
            label="점검일"
            isRequired
            size="lg"
            max={todayInSeoul() as DateInputProps['max']}
            value={draft.foundOn as DateInputProps['value']}
            onChange={(foundOn) => update({ foundOn: foundOn ?? '' })}
            status={errorOf('what', 'foundOn') ? { type: 'error', message: errorOf('what', 'foundOn') } : undefined}
          />
        </FormLayout>
      )}

      {current === 'photos' && isSpread && (
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={2}>고른 사진을 확인해 주세요</Heading>
            <Text color="secondary">
              하자가 있는 곳을 누르면 빨간 동그라미가 생깁니다.
              {picked.length > 2 && ' 리포트에는 앞의 두 장만 들어가고, 나머지는 하자 상세에서 볼 수 있습니다.'}
            </Text>
          </VStack>
          <Grid columns={{ minWidth: 260, max: 2 }} gap={4}>
            {picked.map((photo, index) => (
              <PickedPhoto
                key={photo.id}
                label={`사진 ${index + 1}`}
                photo={photo}
                onChange={(next) => setPhotos(draft.photos.flatMap((p) => (p.id !== photo.id ? [p] : next ? [next] : [])))}
              />
            ))}
          </Grid>
        </VStack>
      )}

      {current === 'photos' && !isSpread && (
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={2}>{scope === 'type' ? '하자 사진을 골라 주세요' : '사진을 두 장 찍어 주세요'}</Heading>
            <Text color="secondary">
              {scope === 'type'
                ? '이웃이 보는 사진입니다. 가족사진, 우편물, 동·호수가 보이지 않게 찍어 주세요. 사진 없이 올려도 됩니다.'
                : '멀리서 한 장, 가까이서 한 장이면 관리센터가 위치와 상태를 모두 알 수 있습니다. 나중에 추가해도 됩니다.'}
            </Text>
          </VStack>
          <Grid columns={{ minWidth: 260, max: 2 }} gap={4}>
            <PhotoInput
              kind="far"
              label="멀리서"
              description="방의 어디쯤인지 보이게"
              value={photoOf('far')}
              onChange={(photo) => setPhoto('far', photo)}
            />
            <PhotoInput
              kind="near"
              label="가까이"
              description="하자가 또렷하게 보이게"
              value={photoOf('near')}
              onChange={(photo) => setPhoto('near', photo)}
            />
          </Grid>
        </VStack>
      )}

      {current === 'check' && draft.part && draft.symptom && (
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={2}>{defectTitle({ ...draft, part: draft.part, symptom: draft.symptom })}</Heading>
            {scope !== 'unit' && (
              <Text color="secondary">
                관리자가 승인하면 {scope === 'type' ? '같은 타입 입주민' : '모든 입주민'}에게 공개됩니다. 작성자는 '입주민'으로만 보입니다.
              </Text>
            )}
          </VStack>
          <MetadataList>
            {canPickScope && <MetadataListItem label="보는 사람">{scope === 'type' ? `${planType} 타입 입주민` : '모든 입주민'}</MetadataListItem>}
            {!isUnit && <MetadataListItem label="자세한 위치">{draft.placeDetail || '-'}</MetadataListItem>}
            <MetadataListItem label="공종">{draft.trade || UNKNOWN_TRADE}</MetadataListItem>
            <MetadataListItem label="설명">{draft.note || '-'}</MetadataListItem>
            <MetadataListItem label="점검일">{shortDate(draft.foundOn)}</MetadataListItem>
            {isUnit && plan && <MetadataListItem label="도면 표시">{draft.pin ? '있음' : '없음'}</MetadataListItem>}
          </MetadataList>
          {draft.photos.length > 0 ? (
            <Grid columns={{ minWidth: 140, max: 3 }} gap={3}>
              {draft.photos.map((photo) => (
                <Photo key={photo.id} photo={photo} alt={photoKindLabel[photo.kind]} caption={photoKindLabel[photo.kind]} />
              ))}
            </Grid>
          ) : (
            <Text color="secondary">사진이 없습니다.</Text>
          )}
        </VStack>
      )}

      <HStack gap={3}>
        {step > 0 && <Button label="이전" size="lg" onClick={() => moveTo(step - 1)} />}
        <StackItem size="fill">
          {step < stepKeys.length - 1 ? (
            <Button label="다음" size="lg" variant="primary" width="100%" onClick={() => goTo(step + 1)} />
          ) : (
            <Button label={submitLabel} size="lg" variant="primary" width="100%" isLoading={isSaving} onClick={submit} />
          )}
        </StackItem>
      </HStack>
    </VStack>
  )
}
