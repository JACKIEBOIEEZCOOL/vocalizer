export type Topic = { id: string; title: string; description: string; body: string; tag: string }
export const base: Topic[] = [
  {
    id: 'divide',
    title: 'Divided by x',
    description: 'Cancelled x and lost a possible root.',
    tag: 'Division',
    body: 'What must be true about x before you can divide by it? Move every term to one side and factor.',
  },
  {
    id: 'reject',
    title: 'Rejected zero',
    description: 'Found zero but left it out.',
    tag: 'Zero counts',
    body: 'Substitute the value you discarded back into the original equation. Do the two sides agree?',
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
    body: 'Checking one value only tests that value. How can factoring help you find all the solutions?',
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
