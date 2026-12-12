// Seeds departments, retail branches, default settings and one test account per role.
// Run: npm run db:seed
//
// Production (Hostinger): `tsx prisma/seed.ts --base` → departments, branches and settings only,
// plus a first admin account from ADMIN_PHONE / ADMIN_NAME (role IT, password = phone, must change it).
// Test accounts are NEVER created in --base mode.
//
// Test accounts: password = phone number. They are created already set up
// (mustChangePassword = false) so you can log in right away. Set SEED_FORCE_SETUP=1
// to have them go through the first-login screen instead.

import { PrismaClient, type Role } from '@prisma/client'
import { DEPARTMENTS, RETAIL_BRANCHES } from '../shared/business/org'
import { normalizePhone } from '../shared/business/phone'
import { hashPassword } from '../shared/business/password'
import { DEFAULT_SETTINGS } from '../shared/business/types'

const prisma = new PrismaClient()

async function main() {
  // Departments
  for (const [i, d] of DEPARTMENTS.entries()) {
    await prisma.department.upsert({
      where: { code: d.code },
      update: { nameAr: d.nameAr, nameEn: d.nameEn, hasBranches: !!d.hasBranches, sortOrder: i },
      create: { code: d.code, nameAr: d.nameAr, nameEn: d.nameEn, hasBranches: !!d.hasBranches, sortOrder: i },
    })
  }
  const departments = await prisma.department.findMany()
  const dept = (code: string) => departments.find(d => d.code === code)!

  // Retail branches
  for (const [i, b] of RETAIL_BRANCHES.entries()) {
    await prisma.branch.upsert({
      where: { code: b.code },
      update: { nameAr: b.nameAr, nameEn: b.nameEn, sortOrder: i, departmentId: dept('retail').id },
      create: { code: b.code, nameAr: b.nameAr, nameEn: b.nameEn, sortOrder: i, departmentId: dept('retail').id },
    })
  }
  const branches = await prisma.branch.findMany()
  const branch = (code: string) => branches.find(b => b.code === code)!

  // Settings (only created if missing — never overwrite what HR changed)
  const settings: Record<string, string> = {
    sickLeaveDays: String(DEFAULT_SETTINGS.sickLeaveDays),
    hourlyLeaveHoursPerMonth: String(DEFAULT_SETTINGS.hourlyLeaveHoursPerMonth),
    weekendDays: DEFAULT_SETTINGS.weekendDays.join(','),
    maxAdvanceInstallments: String(DEFAULT_SETTINGS.maxAdvanceInstallments),
  }
  for (const [key, value] of Object.entries(settings)) {
    await prisma.setting.upsert({ where: { key }, update: {}, create: { key, value } })
  }

  await seedSuperAdmin()

  if (process.argv.includes('--base')) {
    await seedAdmin()
    console.log(`Seeded ${departments.length} departments, ${branches.length} branches and settings (base mode).`)
    return
  }

  // Test accounts
  const forceSetup = process.env.SEED_FORCE_SETUP === '1'
  const users: {
    phone: string
    name: string
    role: Role
    position: string
    department?: string
    branch?: string
    salary: number
  }[] = [
    { phone: '0790000001', name: 'المدير التنفيذي', role: 'CEO', position: 'CEO', salary: 3000 },
    { phone: '0790000002', name: 'مسؤول الموارد البشرية', role: 'HR', position: 'Head of HR', department: 'hr', salary: 1200 },
    { phone: '0790000003', name: 'مسؤول تقنية المعلومات', role: 'IT', position: 'IT Manager', salary: 1100 },
    { phone: '0790000004', name: 'مدير التسويق', role: 'DIRECTOR', position: 'Marketing Director', department: 'marketing', salary: 1000 },
    { phone: '0790000005', name: 'موظف تسويق', role: 'EMPLOYEE', position: 'Designer', department: 'marketing', salary: 500 },
    { phone: '0790000006', name: 'مدير المعارض', role: 'DIRECTOR', position: 'Retail Director', department: 'retail', salary: 1000 },
    { phone: '0790000007', name: 'موظف إكسبرس ماركا', role: 'EMPLOYEE', position: 'Sales', department: 'retail', branch: 'express_marka', salary: 400 },
  ]

  for (const u of users) {
    const data = {
      name: u.name,
      role: u.role,
      position: u.position,
      departmentId: u.department ? dept(u.department).id : null,
      branchId: u.branch ? branch(u.branch).id : null,
      baseSalary: u.salary,
      hireDate: new Date(Date.UTC(2024, 0, 1)),
    }
    await prisma.user.upsert({
      where: { phone: u.phone },
      update: data,
      create: {
        ...data,
        phone: u.phone,
        passwordHash: await hashPassword(u.phone),
        mustChangePassword: forceSetup,
      },
    })
  }

  console.log(`Seeded ${departments.length} departments, ${branches.length} branches, ${users.length} test users.`)
  console.table(users.map(u => ({ role: u.role, phone: u.phone, password: u.phone })))
}

/** Super admin (role IT): created if missing, otherwise updated — role, active flag and password are reset every run. */
const SUPER_ADMIN = { phone: '0799263494', password: '0799263494', name: 'Super Admin' }

async function seedSuperAdmin() {
  const phone = normalizePhone(SUPER_ADMIN.phone)!
  const passwordHash = await hashPassword(SUPER_ADMIN.password)
  const user = await prisma.user.upsert({
    where: { phone },
    update: { passwordHash, role: 'IT', isActive: true, mustChangePassword: false },
    create: {
      phone,
      name: SUPER_ADMIN.name,
      passwordHash,
      role: 'IT',
      position: 'Super Admin',
      isActive: true,
      mustChangePassword: false,
    },
  })
  console.log(`Super admin ready: id=${user.id} phone=${user.phone} role=${user.role}`)
}

/** First admin for production: only created when ADMIN_PHONE is set and that phone doesn't exist yet. */
async function seedAdmin() {
  const phone = normalizePhone(process.env.ADMIN_PHONE)
  if (!process.env.ADMIN_PHONE) return
  if (!phone) {
    console.warn(`ADMIN_PHONE "${process.env.ADMIN_PHONE}" is not a valid Jordanian mobile number — admin not created.`)
    return
  }
  const exists = await prisma.user.findUnique({ where: { phone } })
  if (exists) return
  await prisma.user.create({
    data: {
      phone,
      name: process.env.ADMIN_NAME || 'IT Admin',
      role: 'IT',
      passwordHash: await hashPassword(phone),
      mustChangePassword: true,
    },
  })
  console.log(`Created admin account ${phone} (password = phone number, must be changed at first login).`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
