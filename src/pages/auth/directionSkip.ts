import { useState } from 'react'

/** 도면 방향을 모르겠다고 답한 사람. 들어올 때마다 다시 묻지 않도록 이 기기에 남긴다. */
const SKIPPED_KEY = 'direction-skipped'

export function useDirectionSkip(uid: string | undefined) {
  const [skippedUid, setSkippedUid] = useState(() => localStorage.getItem(SKIPPED_KEY))
  const skip = () => {
    if (!uid) return
    localStorage.setItem(SKIPPED_KEY, uid)
    setSkippedUid(uid)
  }
  return { isSkipped: uid !== undefined && skippedUid === uid, skip }
}
