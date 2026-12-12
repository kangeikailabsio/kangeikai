/**
 * What the office says first when someone arrives (#336): who is in, counting the others and not
 * the person themselves. The same words for everyone for now, new account or not.
 */
export function greetingText(name: string, others: number): string {
  const welcome = name.trim() === '' ? 'Welcome back.' : `Welcome back, ${name.trim()}.`
  if (others === 0)
    return `${welcome} You're the first one in.`
  return `${welcome} ${others} ${others === 1 ? 'person is' : 'people are'} in`
}
