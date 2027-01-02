import { z } from 'zod'
import { normalizePhone } from '#shared/business/phone'
import { formatWeekendDays, parseDateOnly } from '#shared/business/calc'
import { hashPassword, isStrongPassword } from '#shared/business/password'
import { prisma } from './prisma'
import { fail } from './http'

/** Fields HR / IT can set on an employee. */
export const employeeSchema = z.object({
  name: z.string().trim().min(1).max(150),
  phone: z.string().min(1),
  email: z.string().trim().email().max(150).nullable().optional().or(z.literal('')),
  smtpHost: z.string().trim().max(255).nullable().optional().or(z.literal('')),
  smtpPort: z.number().int().min(1).max(65535).nullable().optional(),
  smtpUsername: z.string().trim().max(255).nullable().optional().or(z.literal('')),
  smtpPassword: z.string().max(1000).optional().or(z.literal('')),
  smtpSecure: z.boolean().optional(),
  position: z.string().trim().max(150).nullable().optional(),
  role: z.enum(['EMPLOYEE', 'DIRECTOR', 'HR', 'IT', 'CEO']),
  company: z.enum(['Action Group', 'Mobile Seven Circle', 'Cedar']),
  departmentId: z.number().int().positive().nullable().optional(),
  branchId: z.number().int().positive().nullable().optional(),
  nationalId: z.string().trim().max(20).nullable().optional().or(z.literal('')),
  baseSalary: z.number().min(0).max(1_000_000),
  socialSecuritySalary: z.number().min(0).max(1_000_000).nullable().optional(),
  socialSecurityEmployerShare: z.number().min(0).max(1_000_000).nullable().optional(),
  socialSecurityEmployeeShare: z.number().min(0).max(1_000_000).nullable().optional(),
  socialSecurityContribution: z.number().min(0).max(1_000_000).nullable().optional(),
  dependentCount: z.number().int().min(0).max(100).optional(),
  dependentContribution: z.number().min(0).max(1_000_000).nullable().optional(),
  dependentEmployeeShare: z.number().min(0).max(1_000_000).nullable().optional(),
  hasContract: z.boolean().optional(),
  contractDetails: z.string().trim().max(4000).nullable().optional().or(z.literal('')),
  allowances: z.array(z.object({ typeId: z.number().int().positive(), amount: z.number().positive().max(1_000_000) })).max(50).optional(),
  hireDate: z.string().nullable().optional(), // YYYY-MM-DD
  isActive: z.boolean().optional(),
  sickLeaveDays: z.number().int().min(0).max(365).nullable().optional(),
  showAnnualBalance: z.boolean().optional(),
  showDepartureBalance: z.boolean().optional(),
  // His weekly days off (0 = Sunday … 6 = Saturday). null = company setting, [] = works every day.
  weekendDays: z.array(z.number().int().min(0).max(6)).max(6).nullable().optional(),
  workStartTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).nullable().optional(),
  workEndTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).nullable().optional(),
  // Optional password typed by HR / IT. Empty = keep the current one (or phone number for a new employee).
  password: z.string().max(100).optional().or(z.literal('')),
  mustChangePassword: z.boolean().optional(),
})

export type EmployeeInput = z.infer<typeof employeeSchema>

/** Validates the relations and converts the input to Prisma data. */
export async function toEmployeeData(input: EmployeeInput, currentId?: number) {
  const phone = normalizePhone(input.phone)
  if (!phone) fail(400, 'invalid_phone')

  const duplicate = await prisma.user.findFirst({ where: { phone, ...(currentId ? { id: { not: currentId } } : {}) } })
  if (duplicate) fail(400, 'phone_taken')

  let departmentId = input.departmentId ?? null
  let branchId = input.branchId ?? null
  if (branchId) {
    const branch = await prisma.branch.findUnique({ where: { id: branchId } })
    if (!branch) fail(400, 'unknown_branch')
    if (departmentId && departmentId !== branch.departmentId) fail(400, 'branch_not_in_department')
    departmentId = branch.departmentId
  }
  if (departmentId) {
    const department = await prisma.department.findUnique({ where: { id: departmentId } })
    if (!department) fail(400, 'unknown_department')
    if (!department.hasBranches) branchId = null
  }

  let hireDate: Date | null = null
  if (input.hireDate) {
    hireDate = parseDateOnly(input.hireDate)
    if (!hireDate) fail(400, 'invalid_date')
  }

  return {
    name: input.name,
    phone,
    email: input.email || null,
    smtpHost: input.smtpHost || null,
    smtpPort: input.smtpPort || null,
    smtpUsername: input.smtpUsername || null,
    ...(input.smtpPassword ? { smtpPassword: input.smtpPassword } : {}),
    smtpSecure: input.smtpSecure ?? true,
    position: input.position || null,
    role: input.role,
    company: input.company,
    departmentId,
    branchId,
    nationalId: input.nationalId || null,
    baseSalary: input.baseSalary,
    socialSecuritySalary: input.socialSecuritySalary ?? null,
    socialSecurityEmployerShare: input.socialSecurityEmployerShare ?? null,
    socialSecurityEmployeeShare: input.socialSecurityEmployeeShare ?? null,
    socialSecurityContribution: input.socialSecurityContribution ?? null,
    dependentCount: input.dependentCount ?? 0,
    dependentContribution: input.dependentContribution ?? null,
    dependentEmployeeShare: input.dependentEmployeeShare ?? null,
    hasContract: input.hasContract ?? false,
    contractDetails: input.contractDetails || null,
    hireDate,
    // Annual leave is always calculated from the hire date — nothing stored
    annualLeaveDays: null,
    sickLeaveDays: input.sickLeaveDays ?? null,
    ...(input.showAnnualBalance !== undefined ? { showAnnualBalance: input.showAnnualBalance } : {}),
    ...(input.showDepartureBalance !== undefined ? { showDepartureBalance: input.showDepartureBalance } : {}),
    // Not sent (e.g. an older client) → leave unchanged
    ...(input.weekendDays !== undefined ? { weekendDays: formatWeekendDays(input.weekendDays) } : {}),
    ...(input.workStartTime !== undefined ? { workStartTime: input.workStartTime || null } : {}),
    ...(input.workEndTime !== undefined ? { workEndTime: input.workEndTime || null } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  }
}

/**
 * Password set by HR / IT on the employee form.
 * Returns {} when no password was typed; otherwise the hash and whether he must change it at first login.
 */
export async function passwordData(input: EmployeeInput, phone: string) {
  if (!input.password) return {}
  if (!isStrongPassword(input.password)) fail(400, 'weak_password')
  return {
    passwordHash: await hashPassword(input.password),
    mustChangePassword: input.mustChangePassword ?? true,
  }
}
