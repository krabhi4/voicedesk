import { NextRequest, NextResponse } from 'next/server'
import { dbRoute, prisma } from '@/lib/db'
import { buildWeek, isValidSlot, newCode, slotLabel } from '@/lib/slots'

export const dynamic = 'force-dynamic'

type Booking = { slotId: string; patientName: string; reason: string; phone?: string | null }

async function book(data: Booking) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.appointment.create({ data: { ...data, code: newCode() } })
    } catch (err) {
      if ((err as { code?: string }).code !== 'P2002') throw err
      const taken = await prisma.appointment.findUnique({ where: { slotId: data.slotId } })
      if (taken) return null
      if (attempt === 5) throw err
    }
  }
}

export const GET = dbRoute(async () => {
  const appointments = await prisma.appointment.findMany({
    select: { slotId: true },
    orderBy: { slotId: 'asc' },
  })
  return NextResponse.json({ appointments })
})

export const POST = dbRoute(async (req: NextRequest) => {
  const body = await req.json().catch(() => null)
  const slotId = typeof body?.slotId === 'string' ? body.slotId.trim() : ''
  const patientName = typeof body?.patientName === 'string' ? body.patientName.trim() : ''
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
  const phone = typeof body?.phone === 'string' ? body.phone.trim() : null

  if (!slotId || !patientName || !reason) {
    return NextResponse.json(
      { error: 'slotId, patientName and reason are required.' },
      { status: 400 },
    )
  }
  if (!isValidSlot(slotId)) {
    return NextResponse.json(
      { error: 'That slot is not on the schedule. Check availability first.' },
      { status: 422 },
    )
  }

  const appointment = await book({ slotId, patientName, reason, phone })
  if (!appointment) {
    return NextResponse.json(
      { error: 'That slot was just taken. Offer the caller a different time.' },
      { status: 409 },
    )
  }
  return NextResponse.json(
    { appointment: { ...appointment, slotLabel: slotLabel(appointment.slotId) } },
    { status: 201 },
  )
})

export const DELETE = dbRoute(async () => {
  await prisma.appointment.deleteMany()
  const week = buildWeek()
  const samples = [
    { day: 1, index: 4, patientName: 'Meera Nair', reason: 'Follow-up consultation' },
    { day: 2, index: 9, patientName: 'Daniel Okafor', reason: 'Annual check-up' },
    { day: 4, index: 2, patientName: 'Sofia Alvarez', reason: 'Blood work review' },
  ]
  for (const s of samples) {
    const slot = week[s.day]?.slots[s.index]
    if (!slot) continue
    await book({ slotId: slot.id, patientName: s.patientName, reason: s.reason })
  }
  return NextResponse.json({ ok: true })
})
