import { NextResponse } from 'next/server'
import { PrismaClient } from './generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 5000,
    }),
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export function dbRoute<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return (...args: A) =>
    handler(...args).catch((err: unknown) => {
      console.error(err)
      return NextResponse.json(
        { error: 'The appointment calendar is unavailable right now. Please try again shortly.' },
        { status: 500 },
      )
    })
}
