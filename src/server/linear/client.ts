export interface LinearIssue {
  id: string
  identifier: string
  title: string
  description: string | null
  status: string
  url: string
}

const ISSUES_QUERY = `
  query FetchIssues($teamId: String!) {
    issues(
      filter: {
        team: { id: { eq: $teamId } }
        state: { type: { nin: ["completed", "cancelled"] } }
      }
      first: 50
    ) {
      nodes {
        id
        identifier
        title
        description
        url
        state { name }
      }
    }
  }
`

interface RawNode {
  id: string
  identifier: string
  title: string
  description: string | null
  url: string
  state: { name: string }
}

interface GraphQLResponse {
  data?: { issues?: { nodes?: RawNode[] } }
  errors?: Array<{ message: string }>
}

export async function fetchLinearIssues(apiKey: string, teamId: string): Promise<LinearIssue[]> {
  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey,
    },
    body: JSON.stringify({ query: ISSUES_QUERY, variables: { teamId } }),
  })
  if (!res.ok) throw new Error(`Linear API error: ${res.status}`)
  const body = await res.json() as GraphQLResponse
  if (body.errors?.length) throw new Error(`Linear GraphQL error: ${JSON.stringify(body.errors)}`)
  return (body.data?.issues?.nodes ?? []).map(n => ({
    id: n.id,
    identifier: n.identifier,
    title: n.title,
    description: n.description,
    status: n.state.name,
    url: n.url,
  }))
}
