import { useCallback, useEffect, useState } from 'react'
import { request } from '../api'

export function useResource(path, token, refresh = 0) {
  const [state, setState] = useState({ loading: true })
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion(current => current + 1), [])
  useEffect(() => {
    const controller = new AbortController()
    if (!path) return
    const key = [path, token, version, refresh].join("|")
    request(path, { token, signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ data, key })
    }).catch(error => {
      if (!controller.signal.aborted) setState({ error: error.message, key })
    })
    return () => controller.abort()
  }, [path, token, version, refresh])
  return { ...(state.key === [path, token, version, refresh].join("|") ? state : { loading: true }), reload }
}

