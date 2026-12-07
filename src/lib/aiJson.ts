/*
 * Shared by the AI imports (routines, foods): the user pastes an AI chat's whole reply, explanation and all, and
 * the JSON is found inside it.
 */

/**
 * Finds the JSON object in an AI reply: inside a code block if there is one, else the outermost braces. Tolerates
 * smart quotes and trailing commas. `what` names the data in error messages ("routine data", "food data").
 */
export function extractJson(text: string, what = 'routine data'): unknown {
  const cleaned = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
  const candidates: string[] = []
  for (const m of cleaned.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) candidates.push(m[1]!)
  const first = cleaned.indexOf('{')
  const last = cleaned.lastIndexOf('}')
  if (first !== -1 && last > first) candidates.push(cleaned.slice(first, last + 1))
  let lastError: unknown
  for (const c of candidates) {
    for (const attempt of [c, c.replace(/,\s*([}\]])/g, '$1')]) {
      try {
        return JSON.parse(attempt.trim())
      } catch (e) {
        lastError = e
      }
    }
  }
  throw new Error(
    candidates.length
      ? `The ${what} isn't valid JSON (${(lastError as Error).message}).`
      : `No ${what} found. Paste the AI’s whole reply, including the \`\`\`json block.`,
  )
}

export function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
