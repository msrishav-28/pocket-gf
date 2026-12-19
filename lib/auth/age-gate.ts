import { DomainError } from '../domain/contracts.ts'

export const MINIMUM_OWNER_AGE = 21

export interface AgeVerificationInput {
  birthDate?: string
  age?: number
}

export interface VerifiedAdultAge {
  age: number
  birthDate?: string
}

function parseCalendarDate(raw: string): { year: number; month: number; day: number } {
  const trimmed = raw.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (!match) {
    throw new DomainError('INVALID_INPUT', 'Birth date must use YYYY-MM-DD format.', ['birthDate'])
  }
  const year = Number.parseInt(match[1], 10)
  const month = Number.parseInt(match[2], 10)
  const day = Number.parseInt(match[3], 10)
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (
    probe.getUTCFullYear() !== year
    || probe.getUTCMonth() !== month - 1
    || probe.getUTCDate() !== day
  ) {
    throw new DomainError('INVALID_INPUT', 'Birth date is not a valid calendar date.', ['birthDate'])
  }
  return { year, month, day }
}

export function calculateAgeYears(birthDate: string, now: Date = new Date()): number {
  const { year, month, day } = parseCalendarDate(birthDate)
  const nowYear = now.getUTCFullYear()
  const nowMonth = now.getUTCMonth() + 1
  const nowDay = now.getUTCDate()

  let age = nowYear - year
  if (nowMonth < month || (nowMonth === month && nowDay < day)) {
    age -= 1
  }
  if (age < 0 || year < 1900) {
    throw new DomainError('INVALID_INPUT', 'Birth date is out of supported range.', ['birthDate'])
  }
  return age
}

export function assertAdultBirthDateOrAge(
  input: AgeVerificationInput,
  now: Date = new Date(),
): VerifiedAdultAge {
  if (input.birthDate !== undefined && input.birthDate.trim().length > 0) {
    const age = calculateAgeYears(input.birthDate, now)
    if (age < MINIMUM_OWNER_AGE) {
      throw new DomainError(
        'AGE_VERIFICATION_REQUIRED',
        'Installation owner must be at least 21 years old.',
        ['birthDate'],
      )
    }
    return { age, birthDate: input.birthDate.trim() }
  }

  if (input.age !== undefined) {
    if (!Number.isInteger(input.age) || input.age < 0 || input.age > 130) {
      throw new DomainError('INVALID_INPUT', 'Owner age must be a valid integer.', ['age'])
    }
    if (input.age < MINIMUM_OWNER_AGE) {
      throw new DomainError(
        'AGE_VERIFICATION_REQUIRED',
        'Installation owner must be at least 21 years old.',
        ['age'],
      )
    }
    return { age: input.age }
  }

  throw new DomainError(
    'AGE_VERIFICATION_REQUIRED',
    'Owner age verification (21+) is required.',
    ['birthDate'],
  )
}
