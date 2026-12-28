export type Topic = { id: string; title: string; description: string; body: string; tag: string }
export const base: Topic[] = [
  {
    id: 'divide',
    title: 'Divided by x',
    description: 'Cancelled x and lost a possible root.',
    tag: 'Division',
    body: 'Dividing by x assumes that x is nonzero. Factor first instead. From x(x − 3) = 0, either x = 0 or x = 3.',
  },
  {
    id: 'reject',
    title: 'Rejected zero',
    description: 'Found zero but left it out.',
    tag: 'Zero counts',
    body: 'You found both roots. The question asks for all real solutions, including zero. Substitute 0 into x² = 3x. It gives 0 = 0, so keep 0 and 3.',
  },
  {
    id: 'ask',
    title: 'Ask a follow-up',
    description: 'The explanation needs another step.',
    tag: 'Follow-up',
    body: 'What did you write just before x = 3? How did you decide you had all the solutions?',
  },
  {
    id: 'checked',
    title: 'Checked one value',
    description: 'Tested 3 without showing how to find other roots.',
    tag: 'One value',
    body: 'Substitution confirms that 3 works. To find all the solutions, put everything on one side and factor. What values make x(x − 3) zero?',
  },
  {
    id: 'correct',
    title: 'Both roots justified',
    description: 'Explained why both solutions work.',
    tag: 'Both roots',
    body: 'You have both roots. Try a different equation and check each root in the original equation.',
  },
]

export function grade(value: string, n: number) {
  const a = value
    .trim()
    .replace(/[{}]/g, '')
    .replace(/[xy]\s*=/gi, '')
    .split(/[,，]|\s+(?:or|and|और)\s+/i)
    .map((x) => x.trim())
  if (!a.length || !a.every((x) => /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(x))) return 'format'
  const vals = new Set(a.map(Number))
  if (vals.size === 2 && vals.has(0) && vals.has(n)) return 'yes'
  return [...vals].every((v) => v === 0 || v === n) ? 'more' : 'wrong'
}
