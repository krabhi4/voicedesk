import { NextRequest, NextResponse } from 'next/server'
import { dbRoute, prisma } from '@/lib/db'
import { normalizeCode, slotLabel } from '@/lib/slots'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ code: string }> }

export const GET = dbRoute(async (_req: NextRequest, { params }: Params) => {
  const { code } = await params
  const appointment = await prisma.appointment.findUnique({
    where: { code: normalizeCode(code) },
    select: { slotId: true },
  })
  if (!appointment) {
    return NextResponse.json({ error: 'No appointment found for that code.' }, { status: 404 })
  }
  return NextResponse.json({ appointment: { slotLabel: slotLabel(appointment.slotId) } })
})

export const DELETE = dbRoute(async (_req: NextRequest, { params }: Params) => {
  const { code } = await params
  const appointment = await prisma.appointment
    .delete({ where: { code: normalizeCode(code) }, select: { slotId: true } })
    .catch((err) => {
      if (err.code === 'P2025') return null
      throw err
    })
  if (!appointment) {
    return NextResponse.json({ error: 'No appointment found for that code.' }, { status: 404 })
  }
  return NextResponse.json({ cancelled: { slotLabel: slotLabel(appointment.slotId) } })
})
