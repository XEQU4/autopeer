// Keep this aligned with the server's Unicode password validation.
export function passwordError(password: string): 'invalid_password' | 'password_whitespace' | undefined {
  const characters = [...password]
  if (characters.length < 8 || characters.length > 128) return 'invalid_password'
  if (characters.some(character => /^\p{White_Space}$/u.test(character) || character === '\uFEFF' || character === '\u200B' || (character >= '\u001c' && character <= '\u001f'))) return 'password_whitespace'
}
