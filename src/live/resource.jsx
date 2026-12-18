import { Button, Card, Feedback, Loader } from '../components'

export function Resource({ result, children }) {
  if (result.loading) return <Loader />
  if (result.error) return <Card><Feedback error>{result.error}</Feedback><Button secondary onClick={result.reload}>Retry</Button></Card>
  if (!result.data) return null
  return children(result.data)
}
