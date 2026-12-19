import { toNextJsHandler } from 'better-auth/next-js'
import { getAuth } from '../../../../lib/auth/auth.ts'
import { DomainError } from '../../../../lib/domain/contracts.ts'
import { toErrorResponse } from '../../../../lib/http/errors.ts'

function isPublicSignUpRequest(request: Request): boolean {
  const pathname = new URL(request.url).pathname.replace(/\/+$/, '')
  return pathname === '/api/auth/sign-up' || pathname.startsWith('/api/auth/sign-up/')
}

async function handle(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  request: Request,
): Promise<Response> {
  if (isPublicSignUpRequest(request)) {
    return toErrorResponse(
      new DomainError('FORBIDDEN', 'Public registration is disabled for this single-owner installation.'),
    )
  }
  try {
    const handlers = toNextJsHandler(getAuth())
    return await handlers[method](request)
  } catch (error) {
    return toErrorResponse(error)
  }
}

export async function GET(request: Request): Promise<Response> {
  return handle('GET', request)
}

export async function POST(request: Request): Promise<Response> {
  return handle('POST', request)
}

export async function PATCH(request: Request): Promise<Response> {
  return handle('PATCH', request)
}

export async function PUT(request: Request): Promise<Response> {
  return handle('PUT', request)
}

export async function DELETE(request: Request): Promise<Response> {
  return handle('DELETE', request)
}
